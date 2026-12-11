<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Str;
use LogicException;

#[Fillable(['name', 'student_number', 'course', 'contact_number', 'emergency_contact', 'organization_id', 'email', 'password', 'role', 'is_active', 'preferences', 'sign_in_identifier'])]
#[Hidden(['password', 'remember_token', 'email', 'email_lookup', 'student_number', 'student_number_lookup', 'contact_number', 'emergency_contact', 'course', 'organization_id', 'sign_in_identifier', 'admin_mfa_secret', 'admin_mfa_recovery_codes'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'name' => 'encrypted',
            'email' => 'encrypted',
            'student_number' => 'encrypted',
            'course' => 'encrypted',
            'contact_number' => 'encrypted',
            'emergency_contact' => 'encrypted',
            'organization_id' => 'encrypted',
            'remember_token' => 'encrypted',
            'admin_mfa_secret' => 'encrypted',
            'admin_mfa_recovery_codes' => 'encrypted:array',
            'email_verified_at' => 'datetime',
            'admin_mfa_confirmed_at' => 'datetime',
            'security_version' => 'integer',
            'admin_mfa_last_counter' => 'integer',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'preferences' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::creating(static function (User $user): void {
            if (! filled($user->sign_in_identifier)) {
                $user->sign_in_identifier = Str::upper(Str::random(12));
            }
        });

        static::saving(static function (User $user): void {
            if ($user->isDirty('email')) {
                $email = Str::lower(trim((string) $user->email));
                $user->email = $email;
                $user->email_lookup = self::emailLookup($email);
            }

            if ($user->isDirty('student_number')) {
                $studentNumber = $user->student_number;
                $studentNumber = is_string($studentNumber) && trim($studentNumber) !== ''
                    ? trim($studentNumber)
                    : null;

                $user->student_number = $studentNumber;
                $user->student_number_lookup = $studentNumber === null
                    ? null
                    : self::studentNumberLookup($studentNumber);
            }
        });
    }

    public static function emailLookup(string $email): string
    {
        return self::lookupHash('email:'.Str::lower(trim($email)));
    }

    public static function studentNumberLookup(string $studentNumber): string
    {
        return self::lookupHash('student-number:'.Str::lower(trim($studentNumber)));
    }

    public function reservations(): HasMany
    {
        return $this->hasMany(Reservation::class);
    }

    public function userNotifications(): HasMany
    {
        return $this->hasMany(UserNotification::class);
    }

    public function browserPushSubscriptions(): HasMany
    {
        return $this->hasMany(BrowserPushSubscription::class);
    }

    public function profilePhoto(): HasOne
    {
        return $this->hasOne(UserProfilePhoto::class);
    }

    private static function lookupHash(string $value): string
    {
        $key = config('security.lookup_key');

        if (! is_string($key) || $key === '') {
            throw new LogicException('DATA_LOOKUP_KEY or APP_KEY must be configured.');
        }

        return hash_hmac('sha256', $value, $key);
    }
}
