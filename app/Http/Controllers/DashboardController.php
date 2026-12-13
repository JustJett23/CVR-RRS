<?php

namespace App\Http\Controllers;

use App\Models\Reservation;
use App\Models\Room;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function index(): Response
    {
        $now = now();
        $todayStart = $now->copy()->startOfDay();
        $todayEnd = $todayStart->copy()->addDay();

        return response()->view('welcome', [
            'roomsByFloor' => $this->roomsByFloor(floorNumber: 1),
            'metrics' => [
                'totalRooms' => Room::query()->reservable()->count(),
                'availableRooms' => Room::query()->reservable()->where('status', 'active')->whereDoesntHave('reservations', fn ($query) => $query->whereIn('status', ['pending', 'approved'])->where('starts_at', '<', $now->copy()->addDay())->where('ends_at', '>', $now))->count(),
                'todayReservations' => Reservation::query()->where('starts_at', '>=', $todayStart)->where('starts_at', '<', $todayEnd)->whereIn('status', ['pending', 'approved'])->count(),
                'pendingRequests' => Reservation::query()->where('status', 'pending')->count(),
            ],
        ])->header('Cache-Control', 'private, max-age=30, stale-while-revalidate=120')
            ->header('Vary', 'Cookie');
    }

    public function floorPlan(): View
    {
        return view('pages.floor-plan', [
            'roomsByFloor' => $this->roomsByFloor(floorNumber: 1),
        ]);
    }

    public function rooms(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'floor' => ['required', 'integer', 'in:1,2,3'],
        ]);

        $floor = (int) $validated['floor'];

        $roomsByFloor = $this->roomsByFloor(floorNumber: $floor);

        return response()->json([
            'data' => $roomsByFloor[$floor] ?? [],
            'meta' => [
                'floor' => $floor,
                'sample' => false,
            ],
        ]);
    }

    public function floorPlanData(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'floor' => ['sometimes', 'integer', 'in:1,2,3,4'],
            'date' => ['sometimes', 'date'],
            'month' => ['sometimes', 'date_format:Y-m'],
            'starts_at' => ['sometimes', 'date_format:H:i'],
            'ends_at' => ['sometimes', 'date_format:H:i', 'after:starts_at'],
        ]);

        $floor = isset($validated['floor']) ? (int) $validated['floor'] : null;
        $rangeStart = isset($validated['month'])
            ? Carbon::parse($validated['month'].'-01')->startOfDay()
            : (isset($validated['date']) ? Carbon::parse($validated['date'])->startOfDay() : null);
        $rangeEnd = isset($validated['month'])
            ? $rangeStart->copy()->addMonth()
            : ($rangeStart?->copy()->addDay());
        $availabilityDate = $rangeStart ?? today()->startOfDay();
        $windowStart = isset($validated['starts_at'])
            ? $availabilityDate->copy()->setTimeFromTimeString($validated['starts_at'])
            : now();
        $windowEnd = isset($validated['ends_at'])
            ? $availabilityDate->copy()->setTimeFromTimeString($validated['ends_at'])
            : $windowStart->copy()->addMinutes(1);
        $roomsByFloor = $this->roomsByFloor($windowStart, $windowEnd, $floor);
        $onlyFutureReservations = $rangeStart === null
            || $rangeStart->isToday()
            || (isset($validated['month']) && $rangeStart->isSameMonth(now()));

        return response()->json([
            'data' => $floor === null
                ? collect($roomsByFloor)->flatten(1)->values()->all()
                : ($roomsByFloor[$floor] ?? []),
            'upcoming' => $this->upcomingReservations($floor, $rangeStart, $rangeEnd, $onlyFutureReservations),
            'meta' => [
                'floor' => $floor,
                'date' => $availabilityDate->toDateString(),
                'month' => $validated['month'] ?? null,
                'generated_at' => now()->toIso8601String(),
                'sample' => false,
            ],
        ]);
    }

    /**
     * Return room availability derived from persisted rooms and reservations.
     *
     * @return array<int, array<int, array{id: string, name: string, type: ?string, capacity: int, equipment: string, status: string, next: string}>>
     */
    private function roomsByFloor(?Carbon $windowStart = null, ?Carbon $windowEnd = null, ?int $floorNumber = null): array
    {
        $now = now();
        $windowStart ??= $now;
        $windowEnd ??= $now->copy()->addMinute();
        $floorNumbers = $floorNumber === null ? [1, 2, 3] : [$floorNumber];

        return Room::query()
            ->reservable()
            ->select(['id', 'floor_id', 'code', 'name', 'type', 'capacity', 'status', 'metadata'])
            ->with([
                'floor:id,number',
                'reservations' => fn ($query) => $query
                    ->select(['id', 'room_id', 'status', 'starts_at', 'ends_at'])
                    ->whereIn('status', ['pending', 'approved'])
                    ->where('ends_at', '>', $windowStart)
                    ->orderBy('starts_at'),
                'maintenancePeriods' => fn ($query) => $query
                    ->select(['id', 'room_id', 'status', 'starts_at', 'ends_at'])
                    ->whereIn('status', ['scheduled', 'active'])
                    ->where('ends_at', '>', $windowStart)
                    ->orderBy('starts_at'),
            ])
            ->whereHas('floor', fn ($query) => $query->whereIn('number', $floorNumbers))
            ->orderBy('code')
            ->get()
            ->groupBy('floor.number')
            ->map(fn ($rooms) => $rooms->map(fn (Room $room): array => $this->roomAvailability($room, $windowStart, $windowEnd, $now))->values()->all())
            ->all();
    }

    /**
     * @return array{id: string, name: string, type: ?string, capacity: int, equipment: string, status: string, next: string, floor: int, directions_url: ?string}
     */
    private function roomAvailability(Room $room, Carbon $windowStart, Carbon $windowEnd, Carbon $now): array
    {
        $maintenance = $room->maintenancePeriods->first(fn ($period): bool => $period->starts_at < $windowEnd && $period->ends_at > $windowStart);
        $reservation = $room->reservations->first(fn ($item): bool => $item->starts_at < $windowEnd && $item->ends_at > $windowStart);
        $status = $room->status;

        if ($status === 'active') {
            $status = $maintenance
                ? 'maintenance'
                : ($reservation?->status === 'approved' && $reservation->starts_at <= $now && $reservation->ends_at > $now ? 'occupied' : ($reservation ? 'reserved' : 'available'));
        } elseif ($status === 'inactive') {
            $status = 'unavailable';
        }

        $equipment = data_get($room->metadata, 'equipment', 'Campus equipment inventory');

        return [
            'id' => $room->code,
            'name' => $room->name,
            'type' => $room->type,
            'capacity' => $room->capacity,
            'equipment' => $equipment,
            'status' => $status,
            'next' => $reservation?->starts_at?->format('g:i A') ?? 'Available now',
            'floor' => $room->floor->number,
            'directions_url' => $this->reservationDirectionsUrl($reservation, $now),
        ];
    }

    /**
     * @return array<int, array{id: int, room: string, room_name: string, floor: int, title: string, starts_at: string, ends_at: string, status: string, directions_url: ?string}>
     */
    private function upcomingReservations(?int $floor, ?Carbon $rangeStart, ?Carbon $rangeEnd, bool $onlyFutureReservations): array
    {
        return Reservation::query()
            ->select(['id', 'room_id', 'starts_at', 'ends_at', 'status'])
            ->with(['room:id,floor_id,code,name', 'room.floor:id,number'])
            ->whereIn('status', ['pending', 'approved'])
            ->when($rangeStart !== null, fn ($query) => $query->where('starts_at', '>=', $rangeStart))
            ->when($rangeEnd !== null, fn ($query) => $query->where('starts_at', '<', $rangeEnd))
            ->when($onlyFutureReservations, fn ($query) => $query->where('starts_at', '>=', now()))
            ->whereHas('room', fn (Builder $query) => $query->reservable())
            ->when($floor !== null, fn ($query) => $query->whereHas('room.floor', fn ($floorQuery) => $floorQuery->where('number', $floor)))
            ->orderBy('starts_at')
            ->when($rangeStart === null, fn ($query) => $query->limit(8))
            ->get()
            ->map(fn (Reservation $reservation): array => [
                'id' => $reservation->id,
                'room' => $reservation->room->code,
                'room_name' => $reservation->room->name,
                'floor' => $reservation->room->floor->number,
                'title' => 'Reserved',
                'starts_at' => $reservation->starts_at->toIso8601String(),
                'ends_at' => $reservation->ends_at->toIso8601String(),
                'status' => $reservation->status,
                'directions_url' => $this->reservationDirectionsUrl($reservation, now()),
            ])
            ->all();
    }

    private function reservationDirectionsUrl(?Reservation $reservation, Carbon $now): ?string
    {
        if ($reservation?->status !== 'approved' || $reservation->ends_at <= $now) {
            return null;
        }

        return URL::temporarySignedRoute(
            'reservations.directions',
            $reservation->ends_at,
            ['reservation' => $reservation->getKey()],
        );
    }
}
