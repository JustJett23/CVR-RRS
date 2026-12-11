<?php

namespace App\Services;

use Illuminate\Support\Str;

class CampusEmailService
{
    public function build(string $fullName, string $studentNumber): string
    {
        $nameParts = preg_match_all('/[a-z0-9]+/i', Str::ascii(Str::lower($fullName)), $matches) === false
            ? []
            : $matches[0];
        $suffixes = ['jr', 'sr', 'ii', 'iii', 'iv'];
        $nameParts = array_values(array_filter($nameParts, static fn (string $part): bool => ! in_array(Str::lower($part), $suffixes, true)));
        $studentId = preg_replace('/[^a-z0-9]/i', '', $studentNumber) ?? '';

        if (count($nameParts) < 2 || $studentId === '') {
            return '';
        }

        $initials = Str::lower(substr($nameParts[0], 0, 1).substr($nameParts[1], 0, 1));
        $surname = Str::lower($nameParts[array_key_last($nameParts)]);

        return "{$initials}{$surname}".Str::lower($studentId).'@navotaspolytechniccollege.edu.ph';
    }
}
