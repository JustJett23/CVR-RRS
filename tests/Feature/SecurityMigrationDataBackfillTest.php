<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\EquipmentRequest;
use App\Models\Reservation;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class SecurityMigrationDataBackfillTest extends TestCase
{
    private string $originalConnection;

    protected function setUp(): void
    {
        parent::setUp();

        $this->originalConnection = DB::getDefaultConnection();
        config(['database.connections.migration_test' => [
            'driver' => 'sqlite',
            'database' => ':memory:',
            'prefix' => '',
            'foreign_key_constraints' => false,
        ]]);
        DB::purge('migration_test');
        DB::setDefaultConnection('migration_test');

        $this->createLegacySchema();
    }

    protected function tearDown(): void
    {
        DB::purge('migration_test');
        DB::setDefaultConnection($this->originalConnection);

        parent::tearDown();
    }

    public function test_migration_encrypts_legacy_personal_and_free_text_records(): void
    {
        $migration = require database_path('migrations/2026_12_08_005501_secure_personal_data_and_remove_legacy_id_credentials.php');

        $timestamp = now()->toDateTimeString();
        DB::table('users')->insert([
            'id' => 1,
            'name' => 'Legacy Student',
            'email' => 'Legacy.Student@example.edu',
            'password' => Hash::make('migration-test-password'),
            'remember_token' => 'legacy-remember-token',
            'role' => 'student',
            'is_active' => true,
            'student_number' => 'STU-250731',
            'course' => 'Computer Science',
            'contact_number' => '09171234567',
            'emergency_contact' => 'Emergency 09181234567',
            'organization_id' => 'ICS',
            'qr_token' => 'legacy-qr-token',
            'onboarding_verified_at' => $timestamp,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);

        $buildingId = DB::table('buildings')->insertGetId([
            'code' => 'TEST',
            'name' => 'Test Building',
            'status' => 'active',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
        $floorId = DB::table('floors')->insertGetId([
            'building_id' => $buildingId,
            'number' => 1,
            'name' => 'First Floor',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
        $roomId = DB::table('rooms')->insertGetId([
            'floor_id' => $floorId,
            'code' => 'A-101',
            'name' => 'Lecture Room',
            'capacity' => 20,
            'status' => 'active',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
        $reservationId = DB::table('reservations')->insertGetId([
            'room_id' => $roomId,
            'user_id' => 1,
            'purpose' => 'Legacy private event',
            'organization_name' => 'Private Student Group',
            'starts_at' => now()->addDays(3)->toDateTimeString(),
            'ends_at' => now()->addDays(3)->addHour()->toDateTimeString(),
            'status' => 'pending',
            'notes' => 'Accessibility details',
            'cancellation_reason' => 'Private reason',
            'decision_reason' => 'Private decision',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
        $equipmentId = DB::table('equipment')->insertGetId([
            'name' => 'Projector',
            'quantity' => 2,
            'available_quantity' => 2,
            'status' => 'active',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
        DB::table('equipment_requests')->insert([
            'equipment_id' => $equipmentId,
            'reservation_id' => $reservationId,
            'requested_by' => 1,
            'quantity' => 1,
            'status' => 'pending',
            'notes' => 'Legacy equipment note',
            'decision_reason' => 'Private equipment reason',
            'return_notes' => 'Private return note',
            'cancellation_reason' => 'Private cancellation note',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
        DB::table('activity_logs')->insert([
            'user_id' => 1,
            'action' => 'reservation.requested',
            'metadata' => json_encode(['email' => 'Legacy.Student@example.edu'], JSON_THROW_ON_ERROR),
            'ip_address' => '127.0.0.1',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
        DB::table('user_notifications')->insert([
            'user_id' => 1,
            'type' => 'reservation.approved',
            'title' => 'Reservation approved',
            'message' => 'Legacy Student requested a room.',
            'data' => json_encode(['reservation_id' => $reservationId], JSON_THROW_ON_ERROR),
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
        DB::table('user_notifications')->insert([
            'user_id' => 1,
            'type' => 'credentials',
            'title' => 'Temporary credentials',
            'message' => 'Legacy temporary password.',
            'data' => json_encode([], JSON_THROW_ON_ERROR),
            'secure_payload' => 'legacy-secret',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);

        $migration->up();

        $storedUser = DB::table('users')->where('id', 1)->first();
        $this->assertNotSame('Legacy Student', $storedUser->name);
        $this->assertSame('Legacy Student', Crypt::decryptString($storedUser->name));
        $this->assertSame('legacy.student@example.edu', User::query()
            ->where('email_lookup', User::emailLookup('legacy.student@example.edu'))
            ->firstOrFail()
            ->email);
        $this->assertSame('STU-250731', Crypt::decryptString($storedUser->student_number));
        $this->assertSame('09171234567', Crypt::decryptString($storedUser->contact_number));
        $this->assertSame('ICS', Crypt::decryptString($storedUser->organization_id));
        $this->assertSame('legacy-remember-token', User::query()->findOrFail(1)->getRememberToken());
        $this->assertFalse(Schema::hasColumn('users', 'qr_token'));

        $reservation = Reservation::query()->findOrFail($reservationId);
        $this->assertSame('Legacy private event', $reservation->purpose);
        $this->assertSame('Private Student Group', $reservation->organization_name);
        $this->assertSame('Accessibility details', $reservation->notes);
        $this->assertSame('Private decision', $reservation->decision_reason);

        $equipmentRequest = EquipmentRequest::query()->firstOrFail();
        $this->assertSame('Legacy equipment note', $equipmentRequest->notes);
        $this->assertSame('Private equipment reason', $equipmentRequest->decision_reason);
        $this->assertSame('Private return note', $equipmentRequest->return_notes);
        $this->assertSame('Private cancellation note', $equipmentRequest->cancellation_reason);

        $activity = ActivityLog::query()->firstOrFail();
        $this->assertSame('Legacy.Student@example.edu', $activity->metadata['email']);
        $this->assertSame('127.0.0.1', $activity->ip_address);

        $notification = UserNotification::query()->where('type', 'reservation.approved')->firstOrFail();
        $this->assertSame('Legacy Student requested a room.', $notification->message);
        $this->assertSame(['reservation_id' => $reservationId], $notification->data);
        $this->assertSame(1, UserNotification::query()->count());
        $this->assertFalse(DB::table('user_notifications')->where('type', 'credentials')->exists());
    }

    private function createLegacySchema(): void
    {
        Schema::create('users', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->rememberToken();
            $table->string('role', 24)->default('student');
            $table->boolean('is_active')->default(true);
            $table->string('student_number')->nullable()->unique();
            $table->string('course')->nullable();
            $table->string('contact_number', 30)->nullable();
            $table->string('emergency_contact')->nullable();
            $table->string('organization_id')->nullable()->index();
            $table->string('qr_token')->nullable()->unique();
            $table->timestamp('onboarding_verified_at')->nullable();
            $table->json('preferences')->nullable();
            $table->timestamps();
        });

        Schema::create('buildings', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 32);
            $table->string('name');
            $table->string('status', 24);
            $table->timestamps();
        });

        Schema::create('floors', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('building_id');
            $table->unsignedSmallInteger('number');
            $table->string('name');
            $table->timestamps();
        });

        Schema::create('rooms', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('floor_id');
            $table->string('code', 32);
            $table->string('name');
            $table->unsignedInteger('capacity')->default(0);
            $table->string('status', 24);
            $table->timestamps();
        });

        Schema::create('equipment', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->unsignedInteger('quantity')->default(0);
            $table->unsignedInteger('available_quantity')->default(0);
            $table->string('status', 24);
            $table->timestamps();
        });

        Schema::create('reservations', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('room_id');
            $table->unsignedBigInteger('user_id');
            $table->string('purpose');
            $table->string('organization_name')->nullable();
            $table->dateTime('starts_at');
            $table->dateTime('ends_at');
            $table->string('status', 24)->default('pending');
            $table->text('notes')->nullable();
            $table->text('cancellation_reason')->nullable();
            $table->text('decision_reason')->nullable();
            $table->timestamps();
        });

        Schema::create('equipment_requests', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('equipment_id');
            $table->unsignedBigInteger('reservation_id');
            $table->unsignedBigInteger('requested_by');
            $table->unsignedInteger('quantity');
            $table->string('status', 24)->default('pending');
            $table->text('notes')->nullable();
            $table->text('decision_reason')->nullable();
            $table->text('return_notes')->nullable();
            $table->text('cancellation_reason')->nullable();
            $table->timestamps();
        });

        Schema::create('activity_logs', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('action', 80);
            $table->json('metadata')->nullable();
            $table->ipAddress('ip_address')->nullable();
            $table->timestamps();
        });

        Schema::create('user_notifications', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->string('type', 50);
            $table->string('title', 160);
            $table->text('message');
            $table->json('data')->nullable();
            $table->text('secure_payload')->nullable();
            $table->timestamps();
        });
    }
}
