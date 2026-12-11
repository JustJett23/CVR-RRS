<?php

namespace Database\Factories;

use App\Models\BrowserPushSubscription;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<BrowserPushSubscription>
 */
class BrowserPushSubscriptionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $endpoint = 'https://push.invalid/'.fake()->uuid();

        return [
            'user_id' => User::factory(),
            'endpoint_hash' => hash('sha256', $endpoint),
            'endpoint' => $endpoint,
            'public_key' => 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
            'auth_token' => 'BTBZMqHH6r4Tts7J_aSIgg',
        ];
    }
}
