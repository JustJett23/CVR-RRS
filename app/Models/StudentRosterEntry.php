<?php

namespace App\Models;

use Database\Factories\StudentRosterEntryFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

#[Fillable(['student_number', 'full_name', 'campus_email', 'course', 'organization_name', 'is_active'])]
#[Hidden(['student_number', 'student_number_lookup', 'full_name', 'campus_email', 'campus_email_lookup', 'course', 'organization_name'])]
class StudentRosterEntry extends Model
{
    /** @use HasFactory<StudentRosterEntryFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'student_number' => 'encrypted',
            'full_name' => 'encrypted',
            'campus_email' => 'encrypted',
            'course' => 'encrypted',
            'organization_name' => 'encrypted',
            'is_active' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saving(static function (StudentRosterEntry $entry): void {
            $entry->student_number = Str::upper(trim((string) $entry->student_number));
            $entry->campus_email = Str::lower(trim((string) $entry->campus_email));
            $entry->student_number_lookup = User::studentNumberLookup($entry->student_number);
            $entry->campus_email_lookup = User::emailLookup($entry->campus_email);
        });
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
