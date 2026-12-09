<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StudentIdVerificationRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'student_number' => ['required', 'string', 'max:32', 'regex:/^[A-Za-z0-9][A-Za-z0-9-]{3,31}$/'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'student_number' => strtoupper(trim((string) $this->input('student_number', ''))),
        ]);
    }
}
