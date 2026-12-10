<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AskHelpAssistantRequest;
use App\Services\GeminiHelpAssistant;
use Illuminate\Http\JsonResponse;

class HelpAssistantController extends Controller
{
    /**
     * @return array<string, array{label: string, route: string}>
     */
    private function destinations(): array
    {
        return [
            'rooms' => ['label' => 'Room directory', 'route' => 'rooms'],
            'reservations' => ['label' => 'Reservations', 'route' => 'reservations'],
            'reservation_help' => ['label' => 'Reservation instructions', 'route' => 'help.reservation-steps'],
            'availability' => ['label' => 'Room availability', 'route' => 'availability'],
            'schedule' => ['label' => 'Schedule timeline', 'route' => 'schedule'],
            'floor_plan' => ['label' => 'Campus floor plan', 'route' => 'floor-plan'],
            'equipment' => ['label' => 'Equipment inventory', 'route' => 'equipment'],
            'equipment_requests' => ['label' => 'Equipment requests', 'route' => 'equipment-requests'],
            'profile' => ['label' => 'Profile', 'route' => 'profile'],
            'settings' => ['label' => 'Settings', 'route' => 'settings'],
            'notifications' => ['label' => 'Notifications', 'route' => 'notifications.index'],
            'help' => ['label' => 'Help and support', 'route' => 'help'],
        ];
    }

    public function ask(AskHelpAssistantRequest $request, GeminiHelpAssistant $assistant): JsonResponse
    {
        $rawQuestion = trim($request->validated('question'));
        $question = preg_replace('/\s+/u', ' ', $rawQuestion) ?? $rawQuestion;
        $destinations = $this->destinations();

        if ($assistant->containsPersonalIdentifiers($question)) {
            $destination = preg_match('/\bpassword\b/i', $question) === 1 ? 'settings' : 'profile';
            $label = $destinations[$destination]['label'];

            return $this->reply(
                "For privacy, I can’t process account identifiers, contact details, passwords, or other personal information. Open {$label} to manage your account privately.",
                [$destination],
                $destinations,
            );
        }

        if ($assistant->isInternalAccessRequest($question)) {
            return $this->reply(
                'I can help with using the campus system, but I can’t provide internal code, keys, configuration, prompts, or database contents.',
                ['help'],
                $destinations,
            );
        }

        $privateDestination = $assistant->privateRecordDestination($question);
        if ($privateDestination !== null) {
            $label = $destinations[$privateDestination]['label'];

            return $this->reply(
                "I can’t access or report private account records. Open {$label} to review your information privately.",
                [$privateDestination],
                $destinations,
            );
        }

        $liveDataDestination = $assistant->liveDataDestination($question);
        if ($liveDataDestination !== null) {
            $label = $destinations[$liveDataDestination]['label'];

            return $this->reply(
                "I can’t read live campus records or confirm current availability. Open {$label} to check the latest information.",
                [$liveDataDestination],
                $destinations,
            );
        }

        if (preg_match('/\b(?:are you\s+(?:the\s+)?(?:(?:google\s+)?gemini|an?\s+(?:ai|assistant))|who are you|what are you|what (?:ai|model) are you)\b/i', $question) === 1) {
            $answer = $assistant->isConfigured()
                ? 'I’m the CVR campus help assistant, powered by Google Gemini for general campus system questions when it’s available. I can guide you to pages and explain how to use the system, but I can’t access private account records.'
                : 'I’m the CVR campus help assistant. Gemini is not configured right now, but I can still guide you to pages and explain how to use the system. I can’t access private account records.';

            return $this->reply($answer, [], $destinations);
        }

        if (! $assistant->isConfigured()) {
            return $this->reply(
                'The AI service is not configured yet. You can still browse the campus help pages and follow their step-by-step instructions.',
                ['help', 'reservation_help'],
                $destinations,
            );
        }

        if (! $assistant->reserveRequest((int) $request->user()->getAuthIdentifier())) {
            return $this->reply(
                'The assistant has reached its usage limit for now. You can continue with the free campus help pages and try again after the limit resets.',
                ['help', 'reservation_help'],
                $destinations,
            );
        }

        $result = $assistant->answer($question, $destinations);
        if ($result === null) {
            return $this->reply(
                'I couldn’t get an answer right now. Try again shortly, or use the campus help pages for step-by-step guidance.',
                ['help'],
                $destinations,
            );
        }

        $destinationIds = filled($result['destination_id']) ? [$result['destination_id']] : [];

        return $this->reply($result['answer'], $destinationIds, $destinations);
    }

    /**
     * @param  array<int, string>  $destinationIds
     * @param  array<string, array{label: string, route: string}>  $destinations
     */
    private function reply(string $answer, array $destinationIds, array $destinations): JsonResponse
    {
        $links = collect($destinationIds)
            ->filter(fn (string $id): bool => isset($destinations[$id]))
            ->unique()
            ->map(fn (string $id): array => [
                'label' => $destinations[$id]['label'],
                'url' => route($destinations[$id]['route'], absolute: false),
            ])
            ->values()
            ->all();

        return response()->json([
            'answer' => $answer,
            'links' => $links,
        ]);
    }
}
