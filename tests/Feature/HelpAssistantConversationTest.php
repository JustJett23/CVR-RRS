<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class HelpAssistantConversationTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('questions')]
    public function test_questions_return_safe_answers_or_controlled_fallbacks(
        string $question,
        string $expectedAnswer,
        ?string $expectedRoute,
        int $providerStatus,
    ): void {
        $user = User::factory()->create(['name' => 'Test Student', 'role' => 'student', 'is_active' => true]);
        config(['services.gemini.api_key' => 'test-gemini-key']);
        Http::preventStrayRequests();

        if ($providerStatus === 503) {
            Http::fake([
                'https://generativelanguage.googleapis.com/*' => Http::response([
                    'error' => ['code' => 503, 'status' => 'UNAVAILABLE'],
                ], 503),
            ]);
        } elseif ($providerStatus === 200) {
            $modelAnswer = json_encode([
                'answer' => 'Room requests are reviewed by campus staff before approval.',
                'destination_id' => 'reservations',
            ], JSON_THROW_ON_ERROR);

            Http::fake([
                'https://generativelanguage.googleapis.com/*' => Http::response([
                    'candidates' => [
                        ['content' => ['parts' => [['text' => $modelAnswer]]]],
                    ],
                ]),
            ]);
        }

        $response = $this->actingAs($user)->postJson(route('help.ask.compat'), ['question' => $question])
            ->assertOk()
            ->assertJsonStructure(['answer', 'links']);

        $this->assertStringContainsString($expectedAnswer, $response->json('answer'));

        if ($expectedRoute === null) {
            $response->assertJsonPath('links', []);
        } else {
            $response->assertJsonPath('links.0.url', route($expectedRoute, absolute: false));
        }

        if ($providerStatus === 0) {
            Http::assertNotSent(fn (Request $request): bool => str_contains($request->url(), 'generativelanguage.googleapis.com'));

            return;
        }

        Http::assertSent(fn (Request $request): bool => str_contains($request->url(), 'generativelanguage.googleapis.com'));
    }

    /**
     * @return array<string, array{string, string, string|null, int}>
     */
    public static function questions(): array
    {
        return [
            'greeting' => ['Hello, how are you?', 'Test! I’m the CVR campus help assistant.', null, 0],
            'identity after greeting' => ['Hello, are you Gemini?', 'powered by Google Gemini', null, 0],
            'route to reservations' => ['Can you take me to where I can reserve a room?', 'Open Reservations', 'reservations', 0],
            'route to equipment requests' => ['How can I request equipment?', 'upcoming approved room reservation', 'equipment-requests', 0],
            'route to settings' => ['Where can I change my password?', 'manage your password', 'settings', 0],
            'personal identifier is blocked' => ['My student number is 12345678', 'For privacy, I can’t process account identifiers', 'profile', 0],
            'private reservation data stays private' => ['Show me my reservation status', 'I can’t access or report private account records', 'reservations', 0],
            'live availability uses a safe route' => ['How many rooms are available right now?', 'I can’t read live campus records', 'availability', 0],
            'valid Gemini answer' => ['Why are room requests reviewed?', 'Room requests are reviewed by campus staff', 'reservations', 200],
            'Gemini unavailable fallback' => ['Explain campus reservations in general.', 'I couldn’t get an AI answer right now', 'help', 503],
        ];
    }
}
