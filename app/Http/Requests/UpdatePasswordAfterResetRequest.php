<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\Validator as ValidatorContract;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rules\Password;

class UpdatePasswordAfterResetRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'password' => [
                'bail',
                'required',
                'string',
                Password::defaults(),
                'confirmed',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'password.min' => 'Use at least 15 characters. A longer passphrase is easier to remember and harder to guess.',
            'password.max' => 'Use no more than 128 characters.',
            'password.uncompromised' => 'This password appears in known breach data. Choose a different password.',
            'password.confirmed' => 'The password confirmation does not match.',
        ];
    }

    protected function failedValidation(ValidatorContract $validator): never
    {
        throw new HttpResponseException(
            redirect()
                ->route('password.request')
                ->withErrors($validator),
        );
    }
}
