<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateAccountSettingsRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'first_name' => ['required', 'string', 'max:100'],
            'middle_name' => ['nullable', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'course' => ['nullable', 'string', 'max:120'],
            'contact_number' => ['nullable', 'string', 'max:40'],
            'preferences' => ['nullable', 'array'],
            'preferences.in_app_notifications' => ['sometimes', 'boolean'],
            'preferences.reservation_updates' => ['sometimes', 'boolean'],
            'preferences.equipment_updates' => ['sometimes', 'boolean'],
            'preferences.push_notifications' => ['sometimes', 'boolean'],
            'preferences.default_duration_minutes' => ['sometimes', 'integer', 'min:30', 'max:480'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $name = collect([
                $this->input('first_name'),
                $this->input('middle_name'),
                $this->input('last_name'),
            ])->filter(fn (mixed $part): bool => is_string($part) && trim($part) !== '')
                ->map(fn (string $part): string => trim($part))
                ->implode(' ');

            if (mb_strlen($name) > 255) {
                $validator->errors()->add('last_name', 'The full name may not be greater than 255 characters.');
            }
        });
    }
}
