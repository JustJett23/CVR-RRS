<?php

namespace App\Http\Controllers;

use App\Http\Requests\UpdateManagedUserRequest;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\AdminMfaService;
use Illuminate\Database\DatabaseManager;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class UserManagementController extends Controller
{
    public function index(Request $request): Response
    {
        $this->authorizeAdmin($request);

        /** @var EloquentCollection<int, User> $users */
        $users = User::query()
            ->select([
                'id',
                'name',
                'email',
                'email_verified_at',
                'student_number',
                'course',
                'contact_number',
                'emergency_contact',
                'organization_id',
                'role',
                'is_active',
                'preferences',
                'created_at',
                'updated_at',
            ])
            ->orderBy('id')
            ->get();

        $roster = $users
            ->sortBy(fn (User $user): string => Str::lower((string) $user->name), SORT_NATURAL | SORT_FLAG_CASE)
            ->map(fn (User $user): array => $this->rosterEntry($user))
            ->values();

        return response()->view('admin.user-management', [
            'users' => $roster,
            'totalUsers' => $roster->count(),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function edit(Request $request, User $user): JsonResponse
    {
        $this->authorizeAdmin($request);

        return response()->json([
            'user' => [
                'id' => $user->getKey(),
                'name' => $user->name,
                'email' => $user->email,
                'email_verified_at' => $user->email_verified_at?->format('M j, Y'),
                'student_number' => $user->student_number,
                'course' => $user->course,
                'contact_number' => $user->contact_number,
                'emergency_contact' => $user->emergency_contact,
                'organization_id' => $user->organization_id,
                'role' => $user->role,
                'is_active' => $user->is_active,
                'email_verified' => $user->email_verified_at !== null,
                'preferences' => $this->normalizedPreferences($user),
            ],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function update(
        UpdateManagedUserRequest $request,
        User $user,
        ActivityLogger $activityLogger,
        AdminMfaService $adminMfa,
        DatabaseManager $database,
    ): JsonResponse {
        $this->authorizeAdmin($request);

        $validated = $request->validated();
        $actor = $request->user();

        if ($request->requiresSensitiveReauthentication()) {
            if (! Hash::check((string) ($validated['admin_password'] ?? ''), $actor->password)) {
                throw ValidationException::withMessages([
                    'admin_password' => 'Confirm your admin password before changing a user email, password, or role.',
                ]);
            }

            $adminMfaCode = (string) ($validated['admin_mfa_code'] ?? '');
            $validAdminMfa = preg_match('/^\d{6}$/', $adminMfaCode) === 1
                ? $adminMfa->verifyAndConsumeCode($actor, $adminMfaCode)
                : $adminMfa->verifyAndConsumeRecoveryCode($actor, $adminMfaCode);

            if (! $validAdminMfa) {
                throw ValidationException::withMessages([
                    'admin_mfa_code' => 'Enter a fresh authenticator code or an unused recovery code.',
                ]);
            }
        }

        $newPassword = $validated['password'] ?? null;
        $emailIsVerified = $validated['email_verified'];
        $preferencesInput = $validated['preferences'];
        $validatedAttributes = Arr::except($validated, [
            'admin_mfa_code',
            'admin_password',
            'email_verified',
            'password',
            'password_confirmation',
            'preferences',
        ]);

        if (filled($newPassword)) {
            $validatedAttributes['password'] = $newPassword;
        }

        [$user, $sessionsRevoked] = $database->transaction(function () use (
            $user,
            $validatedAttributes,
            $emailIsVerified,
            $preferencesInput,
            $activityLogger,
            $actor,
        ): array {
            $user = User::query()->lockForUpdate()->findOrFail($user->getKey());
            $emailVerifiedAt = $emailIsVerified
                ? ($user->email_verified_at ?? now())
                : null;
            $preferences = array_replace($this->normalizedPreferences($user), $preferencesInput);
            $attributes = [...$validatedAttributes, 'preferences' => $preferences];
            $changedFields = [];

            foreach ($attributes as $field => $value) {
                if ($user->getAttribute($field) !== $value) {
                    $changedFields[] = $field;
                }
            }

            if ($user->email_verified_at !== $emailVerifiedAt) {
                $changedFields[] = 'email_verified_at';
            }

            $sensitiveFields = array_intersect(['email', 'password', 'role'], $changedFields);
            $sessionsRevoked = $sensitiveFields !== [];

            $user->fill($attributes);
            $user->email_verified_at = $emailVerifiedAt;

            if ($sessionsRevoked) {
                $user->forceFill([
                    'security_version' => (int) $user->security_version + 1,
                    'remember_token' => Str::random(60),
                ]);
                $changedFields[] = 'active_sessions_revoked';
            }

            $user->save();

            if ($changedFields !== []) {
                $activityLogger->record($actor, 'user.updated', $user, [
                    'fields' => $changedFields,
                ]);
            }

            return [$user, $sessionsRevoked];
        });

        return response()->json([
            'message' => 'User changes saved.',
            'sessions_revoked' => $sessionsRevoked,
            'user' => $this->rosterEntry($user->refresh()),
        ])->header('Cache-Control', 'private, no-store');
    }

    /** @return array<string, mixed> */
    private function rosterEntry(User $user): array
    {
        $name = trim((string) $user->name);
        $maskedEmail = $this->maskEmail((string) $user->email);
        $preferences = $this->normalizedPreferences($user);
        $preferenceSummary = implode(' · ', [
            'Alerts '.($preferences['in_app_notifications'] ? 'on' : 'off'),
            'Reservations '.($preferences['reservation_updates'] ? 'on' : 'off'),
            'Equipment '.($preferences['equipment_updates'] ? 'on' : 'off'),
            ((int) $preferences['default_duration_minutes'] / 60).' hr default',
        ]);
        $emailStatus = $user->email_verified_at?->format('M j, Y') ?? 'Not verified';
        $createdAt = $user->created_at?->format('M j, Y') ?? '—';
        $updatedAt = $user->updated_at?->format('M j, Y') ?? '—';
        $search = Str::lower(implode(' ', array_filter([
            (string) $user->getKey(),
            $name,
            $user->student_number,
            $user->course,
            $user->contact_number,
            $user->emergency_contact,
            $user->organization_id,
            $maskedEmail,
            $user->role,
            $user->is_active ? 'active enabled' : 'inactive disabled',
            $preferenceSummary,
            $emailStatus,
            $createdAt,
            $updatedAt,
        ], fn (mixed $value): bool => is_string($value) && $value !== '')));

        return [
            'id' => $user->getKey(),
            'name' => $name === '' ? '' : Str::title($name),
            'student_number' => $user->student_number,
            'course' => $user->course,
            'contact_number' => $user->contact_number,
            'emergency_contact' => $user->emergency_contact,
            'organization_id' => $user->organization_id,
            'email_masked' => $maskedEmail,
            'email_status' => $emailStatus,
            'password_masked' => 'Not shown',
            'preference_summary' => $preferenceSummary,
            'role' => $user->role,
            'is_active' => $user->is_active,
            'created_at' => $createdAt,
            'updated_at' => $updatedAt,
            'search' => $search,
        ];
    }

    /** @return array{in_app_notifications: bool, reservation_updates: bool, equipment_updates: bool, default_duration_minutes: int} */
    private function normalizedPreferences(User $user): array
    {
        return array_replace([
            'in_app_notifications' => true,
            'reservation_updates' => true,
            'equipment_updates' => true,
            'default_duration_minutes' => 120,
        ], $user->preferences ?? []);
    }

    private function maskEmail(string $email): string
    {
        if (! str_contains($email, '@')) {
            return '******';
        }

        [$localPart, $domain] = explode('@', $email, 2);

        $visibleCharacters = min(5, max(1, strlen($localPart) - 2));

        return substr($localPart, 0, $visibleCharacters).'******@'.$domain;
    }

    private function authorizeAdmin(Request $request): void
    {
        abort_unless($request->user()?->role === 'admin', 403);
    }
}
