<?php

namespace App\Http\Controllers;

use App\Http\Requests\ReportRangeRequest;
use App\Models\ActivityLog;
use App\Models\EquipmentRequest;
use App\Models\Reservation;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\View\View;

class InsightsController extends Controller
{
    public function reports(ReportRangeRequest $request): View
    {
        $validated = $request->validated();
        $startDate = Carbon::parse($validated['start_date'] ?? today()->subDays(29)->toDateString())->startOfDay();
        $endDate = Carbon::parse($validated['end_date'] ?? today()->toDateString())->endOfDay();
        $dateRange = $startDate->format('M j, Y').' – '.$endDate->format('M j, Y');
        $reservations = Reservation::query()->whereBetween('reservations.created_at', [$startDate, $endDate]);
        $equipmentRequests = EquipmentRequest::query()->whereBetween('equipment_requests.created_at', [$startDate, $endDate]);
        $reservationDetails = (clone $reservations)->get(['starts_at', 'organization_name']);

        return view('pages.reports', [
            'startDate' => $startDate,
            'endDate' => $endDate,
            'dateRange' => $dateRange,
            'totals' => [
                'rooms' => Room::query()->count(),
                'reservations' => (clone $reservations)->count(),
                'approved' => (clone $reservations)->where('status', 'approved')->count(),
                'pending' => (clone $reservations)->where('status', 'pending')->count(),
                'cancelled' => (clone $reservations)->where('status', 'cancelled')->count(),
                'equipment_requests' => (clone $equipmentRequests)->count(),
            ],
            'byStatus' => (clone $reservations)->selectRaw('status, COUNT(*) as total')->groupBy('status')->orderBy('status')->get(),
            'byRoom' => (clone $reservations)->join('rooms', 'reservations.room_id', '=', 'rooms.id')
                ->selectRaw('rooms.name as room_name, COUNT(*) as total')->groupBy('rooms.name')->orderByDesc('total')->limit(8)->get(),
            'peakTimes' => $reservationDetails->groupBy(fn (Reservation $reservation): string => $reservation->starts_at->format('g A'))
                ->map(fn ($items, string $hour): array => ['hour' => $hour, 'total' => $items->count()])
                ->sortByDesc('total')->take(6),
            'byOrganization' => $reservationDetails->filter(fn (Reservation $reservation): bool => filled($reservation->organization_name))
                ->groupBy('organization_name')
                ->map(fn ($items, string $organization): array => ['organization' => $organization, 'total' => $items->count()])
                ->sortByDesc('total')->take(8),
            'byEquipment' => (clone $equipmentRequests)
                ->join('equipment', 'equipment_requests.equipment_id', '=', 'equipment.id')
                ->selectRaw('equipment.name as equipment_name, SUM(equipment_requests.quantity) as total')
                ->groupBy('equipment.name')->orderByDesc('total')->limit(8)->get(),
        ]);
    }

    public function activityLogs(Request $request): View
    {
        abort_unless(in_array($request->user()->role, ['admin', 'creator'], true), 403);
        $assistantAction = 'help.assistant_asked';
        $assistantActivityQuery = ActivityLog::query()->where('action', $assistantAction);

        return view('pages.activity-logs', [
            'assistantActivityCount' => (clone $assistantActivityQuery)->count(),
            'assistantActivities' => (clone $assistantActivityQuery)
                ->with('user:id,name')->orderByDesc('id')->limit(5)->get(),
            'activities' => ActivityLog::query()->with(['user:id,name,student_number', 'subject'])
                ->where('action', '!=', $assistantAction)
                ->latest()->paginate(30)->withQueryString(),
        ]);
    }

    public function moreHelpAssistantActivity(Request $request): JsonResponse
    {
        abort_unless(in_array($request->user()->role, ['admin', 'creator'], true), 403);
        $validated = $request->validate(['before' => ['required', 'integer', 'min:1']]);

        $activities = ActivityLog::query()
            ->with('user:id,name')
            ->where('action', 'help.assistant_asked')
            ->where('id', '<', $validated['before'])
            ->orderByDesc('id')
            ->limit(11)
            ->get();
        $hasMore = $activities->count() > 10;
        $items = $activities->take(10)->values();

        return response()->json([
            'data' => $items->map(fn (ActivityLog $activity): array => [
                'id' => $activity->id,
                'created_at' => $activity->created_at->toIso8601String(),
                'actor' => $activity->user?->name ?? 'System',
                'action' => (string) str($activity->action)->replace('.', ' · ')->headline(),
                'intent' => data_get($activity->metadata, 'intent'),
                'question' => data_get($activity->metadata, 'question'),
                'answer' => data_get($activity->metadata, 'answer'),
            ]),
            'has_more' => $hasMore,
            'next_cursor' => $items->last()?->id,
        ]);
    }
}
