<?php

use App\Models\User;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropUnique('users_email_unique');
            $table->dropUnique('users_student_number_unique');
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->text('name')->change();
            $table->text('email')->change();
            $table->text('student_number')->nullable()->change();
            $table->text('course')->nullable()->change();
            $table->text('contact_number')->nullable()->change();
            $table->text('emergency_contact')->nullable()->change();
            $table->dropIndex('users_organization_id_index');
            $table->text('organization_id')->nullable()->change();
            $table->text('remember_token')->nullable()->change();
            $table->char('email_lookup', 64)->nullable();
            $table->char('student_number_lookup', 64)->nullable();
        });

        DB::table('users')->orderBy('id')->chunkById(250, function (Collection $users): void {
            foreach ($users as $user) {
                $email = Str::lower(trim($this->decryptStringIfEncrypted((string) $user->email)));
                $studentNumber = $user->student_number === null
                    ? null
                    : trim($this->decryptStringIfEncrypted((string) $user->student_number));
                $studentNumber = $studentNumber === '' ? null : $studentNumber;

                DB::table('users')->where('id', $user->id)->update([
                    'name' => $this->encryptString($this->decryptStringIfEncrypted((string) $user->name)),
                    'email' => $this->encryptString($email),
                    'email_lookup' => User::emailLookup($email),
                    'student_number' => $studentNumber === null ? null : $this->encryptString($studentNumber),
                    'student_number_lookup' => $studentNumber === null ? null : User::studentNumberLookup($studentNumber),
                    'course' => $this->encryptNullable($this->decryptNullable($user->course)),
                    'contact_number' => $this->encryptNullable($this->decryptNullable($user->contact_number)),
                    'emergency_contact' => $this->encryptNullable($this->decryptNullable($user->emergency_contact)),
                    'organization_id' => $this->encryptNullable($this->decryptNullable($user->organization_id)),
                    'remember_token' => $this->encryptNullable($this->decryptNullable($user->remember_token)),
                    'qr_token' => null,
                ]);
            }
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->char('email_lookup', 64)->nullable(false)->change();
            $table->unique('email_lookup');
            $table->unique('student_number_lookup');
            $table->dropUnique('users_qr_token_unique');
            $table->dropColumn(['qr_token', 'onboarding_verified_at']);
        });

        Schema::table('reservations', function (Blueprint $table): void {
            $table->text('purpose')->change();
            $table->text('organization_name')->nullable()->change();
        });

        DB::table('reservations')->orderBy('id')->chunkById(250, function (Collection $reservations): void {
            foreach ($reservations as $reservation) {
                DB::table('reservations')->where('id', $reservation->id)->update([
                    'purpose' => $this->encryptString($this->decryptStringIfEncrypted((string) $reservation->purpose)),
                    'organization_name' => $this->encryptNullable($this->decryptNullable($reservation->organization_name)),
                    'notes' => $this->encryptNullable($this->decryptNullable($reservation->notes)),
                    'cancellation_reason' => $this->encryptNullable($this->decryptNullable($reservation->cancellation_reason)),
                    'decision_reason' => $this->encryptNullable($this->decryptNullable($reservation->decision_reason)),
                ]);
            }
        });

        DB::table('equipment_requests')->orderBy('id')->chunkById(250, function (Collection $requests): void {
            foreach ($requests as $request) {
                DB::table('equipment_requests')->where('id', $request->id)->update([
                    'notes' => $this->encryptNullable($this->decryptNullable($request->notes)),
                    'decision_reason' => $this->encryptNullable($this->decryptNullable($request->decision_reason)),
                    'return_notes' => $this->encryptNullable($this->decryptNullable($request->return_notes)),
                    'cancellation_reason' => $this->encryptNullable($this->decryptNullable($request->cancellation_reason)),
                ]);
            }
        });

        Schema::table('activity_logs', function (Blueprint $table): void {
            $table->longText('metadata')->nullable()->change();
            $table->text('ip_address')->nullable()->change();
        });

        DB::table('activity_logs')->orderBy('id')->chunkById(250, function (Collection $activities): void {
            foreach ($activities as $activity) {
                $metadataJson = $this->decryptNullable($activity->metadata);
                $metadata = $metadataJson === null
                    ? null
                    : json_encode(json_decode($metadataJson, true, 512, JSON_THROW_ON_ERROR), JSON_THROW_ON_ERROR);

                DB::table('activity_logs')->where('id', $activity->id)->update([
                    'metadata' => $this->encryptNullable($metadata),
                    'ip_address' => $this->encryptNullable($this->decryptNullable($activity->ip_address)),
                ]);
            }
        });

        DB::table('user_notifications')
            ->whereIn('type', ['credentials', 'organization_id', 'qr_access'])
            ->delete();

        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->longText('message')->change();
            $table->longText('data')->nullable()->change();
        });

        DB::table('user_notifications')->orderBy('id')->chunkById(250, function (Collection $notifications): void {
            foreach ($notifications as $notification) {
                $dataJson = $this->decryptNullable($notification->data);
                $data = $dataJson === null
                    ? null
                    : json_encode(json_decode($dataJson, true, 512, JSON_THROW_ON_ERROR), JSON_THROW_ON_ERROR);

                DB::table('user_notifications')->where('id', $notification->id)->update([
                    'message' => $this->encryptString($this->decryptStringIfEncrypted((string) $notification->message)),
                    'data' => $this->encryptNullable($data),
                ]);
            }
        });

        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->dropColumn('secure_payload');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropUnique('users_email_lookup_unique');
            $table->dropUnique('users_student_number_lookup_unique');
        });

        DB::table('users')->orderBy('id')->chunkById(250, function (Collection $users): void {
            foreach ($users as $user) {
                DB::table('users')->where('id', $user->id)->update([
                    'name' => $this->decryptStringIfEncrypted((string) $user->name),
                    'email' => $this->decryptStringIfEncrypted((string) $user->email),
                    'student_number' => $this->decryptNullable($user->student_number),
                    'course' => $this->decryptNullable($user->course),
                    'contact_number' => $this->decryptNullable($user->contact_number),
                    'emergency_contact' => $this->decryptNullable($user->emergency_contact),
                    'organization_id' => $this->decryptNullable($user->organization_id),
                    'remember_token' => $this->decryptNullable($user->remember_token),
                ]);
            }
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn(['email_lookup', 'student_number_lookup']);
            $table->string('name')->change();
            $table->string('email')->change();
            $table->string('student_number')->nullable()->change();
            $table->string('course')->nullable()->change();
            $table->string('contact_number', 30)->nullable()->change();
            $table->string('emergency_contact')->nullable()->change();
            $table->string('organization_id')->nullable()->change();
            $table->string('remember_token', 100)->nullable()->change();
            $table->string('qr_token')->nullable()->unique();
            $table->timestamp('onboarding_verified_at')->nullable();
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->unique('email');
            $table->unique('student_number');
            $table->index('organization_id');
        });

        DB::table('reservations')->orderBy('id')->chunkById(250, function (Collection $reservations): void {
            foreach ($reservations as $reservation) {
                DB::table('reservations')->where('id', $reservation->id)->update([
                    'purpose' => $this->decryptStringIfEncrypted((string) $reservation->purpose),
                    'organization_name' => $this->decryptNullable($reservation->organization_name),
                    'notes' => $this->decryptNullable($reservation->notes),
                    'cancellation_reason' => $this->decryptNullable($reservation->cancellation_reason),
                    'decision_reason' => $this->decryptNullable($reservation->decision_reason),
                ]);
            }
        });

        Schema::table('reservations', function (Blueprint $table): void {
            $table->string('purpose')->change();
            $table->string('organization_name')->nullable()->change();
        });

        DB::table('equipment_requests')->orderBy('id')->chunkById(250, function (Collection $requests): void {
            foreach ($requests as $request) {
                DB::table('equipment_requests')->where('id', $request->id)->update([
                    'notes' => $this->decryptNullable($request->notes),
                    'decision_reason' => $this->decryptNullable($request->decision_reason),
                    'return_notes' => $this->decryptNullable($request->return_notes),
                    'cancellation_reason' => $this->decryptNullable($request->cancellation_reason),
                ]);
            }
        });

        DB::table('activity_logs')->orderBy('id')->chunkById(250, function (Collection $activities): void {
            foreach ($activities as $activity) {
                $metadataJson = $this->decryptNullable($activity->metadata);
                $metadata = $metadataJson === null
                    ? null
                    : json_encode(json_decode($metadataJson, true, 512, JSON_THROW_ON_ERROR), JSON_THROW_ON_ERROR);

                DB::table('activity_logs')->where('id', $activity->id)->update([
                    'metadata' => $metadata,
                    'ip_address' => $this->decryptNullable($activity->ip_address),
                ]);
            }
        });

        Schema::table('activity_logs', function (Blueprint $table): void {
            $table->json('metadata')->nullable()->change();
            $table->ipAddress('ip_address')->nullable()->change();
        });

        DB::table('user_notifications')->orderBy('id')->chunkById(250, function (Collection $notifications): void {
            foreach ($notifications as $notification) {
                $dataJson = $this->decryptNullable($notification->data);
                $data = $dataJson === null
                    ? null
                    : json_encode(json_decode($dataJson, true, 512, JSON_THROW_ON_ERROR), JSON_THROW_ON_ERROR);

                DB::table('user_notifications')->where('id', $notification->id)->update([
                    'message' => $this->decryptStringIfEncrypted((string) $notification->message),
                    'data' => $data,
                ]);
            }
        });

        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->text('message')->change();
            $table->json('data')->nullable()->change();
        });

        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->text('secure_payload')->nullable();
        });
    }

    private function encryptNullable(mixed $value): ?string
    {
        return $value === null ? null : $this->encryptString($this->decryptStringIfEncrypted((string) $value));
    }

    private function decryptNullable(mixed $value): ?string
    {
        return $value === null ? null : $this->decryptStringIfEncrypted((string) $value);
    }

    private function encryptString(string $value): string
    {
        try {
            Crypt::decryptString($value);

            return $value;
        } catch (DecryptException $exception) {
            if ($this->looksLikeCiphertext($value)) {
                throw $exception;
            }

            return Crypt::encryptString($value);
        }
    }

    private function decryptStringIfEncrypted(string $value): string
    {
        try {
            return Crypt::decryptString($value);
        } catch (DecryptException $exception) {
            if ($this->looksLikeCiphertext($value)) {
                throw $exception;
            }

            return $value;
        }
    }

    private function looksLikeCiphertext(string $value): bool
    {
        $decoded = base64_decode($value, true);

        if ($decoded === false) {
            return false;
        }

        $payload = json_decode($decoded, true);

        return is_array($payload)
            && isset($payload['iv'], $payload['value'], $payload['mac']);
    }
};
