<?php

namespace Database\Factories;

use App\Models\StudentRosterEntry;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<StudentRosterEntry>
 */
class StudentRosterEntryFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'student_number' => 'TEST-'.Str::upper(Str::random(8)),
            'full_name' => fake()->name(),
            'campus_email' => fake()->unique()->safeEmail(),
            'course' => fake()->optional()->words(2, true),
            'organization_name' => fake()->optional()->company(),
            'is_active' => true,
        ];
    }
}
