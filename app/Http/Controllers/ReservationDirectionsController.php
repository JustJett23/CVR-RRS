<?php

namespace App\Http\Controllers;

use App\Models\Reservation;
use Illuminate\Http\Response;
use Illuminate\View\View;

class ReservationDirectionsController extends Controller
{
    public function __invoke(Reservation $reservation): Response|View
    {
        abort_unless($reservation->status === 'approved', 404);

        $room = $reservation->room()->with(['floor.building'])->firstOrFail();
        $floor = $room->floor;
        $floorNumber = (int) $floor->number;
        $floorPlan = match ($floorNumber) {
            1 => '2F',
            2 => '3F',
            3 => '4F',
            4 => 'RD',
            default => null,
        };

        abort_if($floorPlan === null, 404);

        return response()->view('pages.directions', [
            'room' => [
                'code' => $room->code,
                'name' => $room->name,
                'building' => $floor->building?->name ?? 'NPC Main Building',
                'floor' => $floor->name,
                'floorNumber' => $floorNumber,
                'floorPlan' => $floorPlan,
            ],
        ])->header('Cache-Control', 'private, no-store');
    }
}
