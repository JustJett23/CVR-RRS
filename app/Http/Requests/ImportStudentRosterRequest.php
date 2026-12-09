<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ImportStudentRosterRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return in_array($this->user()?->role, ['admin', 'creator'], true);
    }

    public function rules(): array
    {
        return [
            'roster_file' => ['required', 'file', 'mimes:csv,txt', 'max:2048'],
        ];
    }
}
