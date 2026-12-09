<?php

namespace Tests\Feature;

use App\Models\Building;
use App\Models\Room;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardRoomsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $floor = Building::create(['code' => 'TEST', 'name' => 'Test Building', 'status' => 'active'])->floors()->create(['number' => 1, 'name' => 'Floor 1']);
        $floor->rooms()->create(['code' => 'RM-101', 'name' => 'Test Room', 'capacity' => 20, 'status' => 'active']);
    }

    public function test_dashboard_renders_reusable_components_and_room_endpoint(): void
    {
        $user = User::factory()->create(['role' => 'admin', 'is_active' => true]);

        $this->actingAs($user)->get(route('dashboard'))
            ->assertOk()
            ->assertSee('Campus Venue Engine')
            ->assertSee('Workspace snapshot')
            ->assertSee('Room availability')
            ->assertSee('data-icon="building"', false)
            ->assertSee('data-icon="calendar"', false)
            ->assertSee('data-endpoint="'.route('dashboard.floor-plan-data').'"', false);
    }

    public function test_room_endpoint_returns_persisted_rooms_for_requested_floor(): void
    {
        $user = User::factory()->create(['role' => 'student', 'is_active' => true]);

        $this->actingAs($user)->getJson(route('dashboard.rooms', ['floor' => 1]))
            ->assertOk()
            ->assertJsonPath('meta.floor', 1)
            ->assertJsonPath('meta.sample', false)
            ->assertJsonPath('data.0.id', 'RM-101');
    }

    public function test_room_endpoint_accepts_model_floor_without_rooms(): void
    {
        $user = User::factory()->create(['role' => 'student', 'is_active' => true]);

        $this->actingAs($user)->getJson(route('dashboard.rooms', ['floor' => 3]))
            ->assertOk()
            ->assertJsonPath('meta.floor', 3)
            ->assertJsonPath('data', []);
    }

    public function test_shared_upcoming_reservation_data_hides_private_purpose(): void
    {
        $user = User::factory()->create(['role' => 'student', 'is_active' => true]);
        $room = Room::query()->firstOrFail();
        $startsAt = now()->addHours(2);

        $room->reservations()->create([
            'user_id' => $user->id,
            'purpose' => 'Private student event details',
            'starts_at' => $startsAt,
            'ends_at' => $startsAt->copy()->addHour(),
            'status' => 'pending',
        ]);

        $this->actingAs($user)
            ->getJson(route('dashboard.floor-plan-data', ['floor' => 1, 'date' => today()->toDateString()]))
            ->assertOk()
            ->assertJsonPath('upcoming.0.title', 'Reserved')
            ->assertDontSee('Private student event details');
    }

    public function test_room_creation_requires_an_authenticated_reviewer(): void
    {
        $this->postJson(route('rooms.store'))->assertUnauthorized();

        $student = User::factory()->create(['role' => 'student', 'is_active' => true]);

        $this->actingAs($student)->postJson(route('rooms.store'))->assertForbidden();
    }
}
