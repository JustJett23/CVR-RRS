<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\Validator;

class UpdateManagedUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === 'admin';
    }

    /** @return array<string, array<mixed>|string> */
    public function rules(): array
    {
        $requiresSensitiveReauthentication = $this->requiresSensitiveReauthentication();

        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'student_number' => ['nullable', 'string', 'max:60'],
            'course' => ['nullable', 'string', 'max:120'],
            'contact_number' => ['nullable', 'string', 'max:30'],
            'emergency_contact' => ['nullable', 'string', 'max:255'],
            'organization_id' => ['nullable', 'string', 'max:255'],
            'role' => ['required', 'string', 'in:admin,creator,student,user'],
            'is_active' => ['required', 'boolean'],
            'email_verified' => ['required', 'boolean'],
            'password' => ['nullable', 'string', Password::defaults(), 'confirmed'],
            'preferences' => ['required', 'array'],
            'preferences.in_app_notifications' => ['required', 'boolean'],
            'preferences.reservation_updates' => ['required', 'boolean'],
            'preferences.equipment_updates' => ['required', 'boolean'],
            'preferences.default_duration_minutes' => ['required', 'integer', 'in:60,120,240'],
            'admin_password' => [Rule::requiredIf($requiresSensitiveReauthentication), 'nullable', 'string', 'max:1024'],
            'admin_mfa_code' => [Rule::requiredIf($requiresSensitiveReauthentication), 'nullable', 'string', 'min:6', 'max:32'],
        ];
    }

    public function requiresSensitiveReauthentication(): bool
    {
        $managedUser = $this->route('user');

        if (! $managedUser instanceof User) {
            return false;
        }

        $email = $this->input('email');
        $role = $this->input('role');

        return (is_string($email) && strtolower(trim($email)) !== strtolower(trim((string) $managedUser->email)))
            || (is_string($role) && $role !== $managedUser->role)
            || $this->filled('password');
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $managedUser = $this->route('user');

            if (! $managedUser instanceof User) {
                return;
            }

            $email = $this->input('email');

            if (is_string($email) && ! $validator->errors()->has('email')) {
                $emailLookup = User::emailLookup($email);
                $emailIsInUse = User::query()
                    ->where('email_lookup', $emailLookup)
                    ->where('id', '!=', $managedUser->getKey())
                    ->exists();

                if ($emailIsInUse) {
                    $validator->errors()->add('email', 'This email address is already assigned to another user.');
                }
            }

            $studentNumber = $this->input('student_number');

            if (is_string($studentNumber)
                && trim($studentNumber) !== ''
                && ! $validator->errors()->has('student_number')) {
                $studentNumberLookup = User::studentNumberLookup($studentNumber);
                $studentNumberIsInUse = User::query()
                    ->where('student_number_lookup', $studentNumberLookup)
                    ->where('id', '!=', $managedUser->getKey())
                    ->exists();

                if ($studentNumberIsInUse) {
                    $validator->errors()->add('student_number', 'This student number is already assigned to another user.');
                }
            }
        });
    }
}
