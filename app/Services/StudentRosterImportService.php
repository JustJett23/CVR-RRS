<?php

namespace App\Services;

use App\Models\StudentRosterEntry;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class StudentRosterImportService
{
    private const array HEADERS = ['student_number', 'name', 'campus_email', 'course', 'organization', 'status'];

    private const int MAX_ROWS = 5000;

    public function import(UploadedFile $file): int
    {
        $handle = fopen($file->getRealPath(), 'rb');

        if ($handle === false) {
            throw ValidationException::withMessages(['roster_file' => 'The roster file could not be read.']);
        }

        try {
            $headers = fgetcsv($handle);
            $headers = is_array($headers) ? array_map(static fn (mixed $header): string => trim((string) $header), $headers) : [];
            if (isset($headers[0])) {
                $headers[0] = preg_replace('/^\xEF\xBB\xBF/', '', $headers[0]) ?? $headers[0];
            }

            if ($headers !== self::HEADERS) {
                throw ValidationException::withMessages([
                    'roster_file' => 'Use the provided roster template and keep its column order.',
                ]);
            }

            return DB::transaction(function () use ($handle): int {
                $processed = 0;
                $line = 1;
                $studentNumbers = [];
                $emails = [];

                while (($values = fgetcsv($handle)) !== false) {
                    $line++;
                    if ($values === [null] || count(array_filter($values, static fn (mixed $value): bool => trim((string) $value) !== '')) === 0) {
                        continue;
                    }

                    if ($line > self::MAX_ROWS + 1 || count($values) !== count(self::HEADERS)) {
                        throw ValidationException::withMessages([
                            'roster_file' => 'The roster has too many rows or an invalid row. No records were imported.',
                        ]);
                    }

                    $row = array_combine(self::HEADERS, array_map(static fn (mixed $value): string => trim((string) $value), $values));
                    $row['status'] = strtolower($row['status']);
                    $validator = Validator::make($row, [
                        'student_number' => ['required', 'string', 'max:32', 'regex:/^[A-Za-z0-9][A-Za-z0-9-]{3,31}$/'],
                        'name' => ['required', 'string', 'max:255'],
                        'campus_email' => ['required', 'email', 'max:255'],
                        'course' => ['nullable', 'string', 'max:120'],
                        'organization' => ['nullable', 'string', 'max:160'],
                        'status' => ['required', 'in:active,inactive'],
                    ]);

                    if ($validator->fails()) {
                        throw ValidationException::withMessages([
                            'roster_file' => "Roster row {$line} is invalid. Correct it and import the file again.",
                        ]);
                    }

                    $studentNumberLookup = User::studentNumberLookup($row['student_number']);
                    $emailLookup = User::emailLookup($row['campus_email']);
                    if (isset($studentNumbers[$studentNumberLookup]) || isset($emails[$emailLookup])) {
                        throw ValidationException::withMessages([
                            'roster_file' => "Roster row {$line} duplicates a student ID or email in this file.",
                        ]);
                    }

                    $studentNumbers[$studentNumberLookup] = true;
                    $emails[$emailLookup] = true;

                    $entry = StudentRosterEntry::query()
                        ->where('student_number_lookup', $studentNumberLookup)
                        ->first() ?? new StudentRosterEntry;

                    $duplicateEmail = StudentRosterEntry::query()
                        ->where('campus_email_lookup', $emailLookup)
                        ->where('student_number_lookup', '!=', $studentNumberLookup)
                        ->exists();

                    if ($duplicateEmail) {
                        throw ValidationException::withMessages([
                            'roster_file' => "Roster row {$line} uses an email assigned to another student.",
                        ]);
                    }

                    $entry->fill([
                        'student_number' => $row['student_number'],
                        'full_name' => $row['name'],
                        'campus_email' => $row['campus_email'],
                        'course' => $row['course'] ?: null,
                        'organization_name' => $row['organization'] ?: null,
                        'is_active' => $row['status'] === 'active',
                    ]);
                    $entry->save();
                    $processed++;
                }

                if ($processed === 0) {
                    throw ValidationException::withMessages(['roster_file' => 'The roster has no student rows.']);
                }

                return $processed;
            });
        } catch (QueryException) {
            throw ValidationException::withMessages([
                'roster_file' => 'The roster could not be imported. Check for duplicate student IDs or emails and try again.',
            ]);
        } finally {
            fclose($handle);
        }
    }
}
