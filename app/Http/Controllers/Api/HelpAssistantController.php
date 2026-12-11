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

        $localGuidance = $this->localGuidance($question);
        if ($localGuidance !== null) {
            $destinationIds = filled($localGuidance['destination_id']) ? [$localGuidance['destination_id']] : [];

            return $this->reply($localGuidance['answer'], $destinationIds, $destinations);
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

        $localGreeting = $this->localGreeting($question, (string) $request->user()->name);
        if ($localGreeting !== null) {
            return $this->reply($localGreeting, [], $destinations);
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
                'I couldn’t get an AI answer right now. I can still guide you through common campus steps and link to system pages. Try asking how to reserve a room or request equipment.',
                ['help'],
                $destinations,
            );
        }

        $destinationIds = filled($result['destination_id']) ? [$result['destination_id']] : [];

        return $this->reply($result['answer'], $destinationIds, $destinations);
    }

    /**
     * @return array{answer: string, destination_id: string}|null
     */
    private function localGuidance(string $question): ?array
    {
        $wantsNavigation = preg_match('/\b(?:where|take me|bring me|route me|go to|open|navigate to|direct me to|show me the)\b/i', $question) === 1;

        if (preg_match('/\b(?:equipment requests?|request(?:ing)? equipment|borrow equipment)\b/i', $question) === 1) {
            return [
                'answer' => 'Equipment requests need an upcoming approved room reservation and active inventory. Open Equipment Requests to submit or follow a request.',
                'destination_id' => 'equipment_requests',
            ];
        }

        $wantsReservationSteps = preg_match('/\b(?:how do i|how can i|steps?|instructions?)\b.{0,50}\b(?:reserve|book|request|make a reservation)\b/i', $question) === 1;
        $wantsReservation = preg_match('/\b(?:reserve|book)\b.{0,40}\broom\b|\brequest a room\b|\bmake a reservation\b/i', $question) === 1;
        $wantsReservationPage = $wantsNavigation && preg_match('/\b(?:reservations?|bookings?|room)\b/i', $question) === 1;

        if ($wantsReservationSteps || $wantsReservation || $wantsReservationPage) {
            $destination = $wantsReservationSteps && ! $wantsNavigation ? 'reservation_help' : 'reservations';

            return [
                'answer' => $destination === 'reservation_help'
                    ? 'To request a room, select a room and future start and end times, enter the purpose, then submit the request for campus review.'
                    : 'Open Reservations to start a room request. Select a room and future start and end times, enter the purpose, then submit it for campus review.',
                'destination_id' => $destination,
            ];
        }

        if (preg_match('/\b(?:profile picture|profile photo|sign[ -]?in qr|qr code|profile page)\b/i', $question) === 1
            || ($wantsNavigation && preg_match('/\bprofile\b/i', $question) === 1)) {
            return [
                'answer' => 'Open Profile to change your picture or download your sign-in QR code.',
                'destination_id' => 'profile',
            ];
        }

        if (preg_match('/\b(?:change|update|reset)\b.{0,30}\bpassword\b|\bpassword settings\b|\bnotification preferences\b/i', $question) === 1
            || ($wantsNavigation && preg_match('/\bsettings\b/i', $question) === 1)) {
            return [
                'answer' => 'Open Settings to manage your password and notification preferences.',
                'destination_id' => 'settings',
            ];
        }

        if (preg_match('/\b(?:room directory|browse rooms?|find a room|room inventory)\b/i', $question) === 1
            || ($wantsNavigation && preg_match('/\brooms?\b/i', $question) === 1)) {
            return [
                'answer' => 'Open the Room Directory to browse campus rooms and their listed details.',
                'destination_id' => 'rooms',
            ];
        }

        if (preg_match('/\b(?:equipment inventory|equipment page|campus equipment)\b/i', $question) === 1
            || ($wantsNavigation && preg_match('/\bequipment\b/i', $question) === 1)) {
            return [
                'answer' => 'Open Equipment to browse the campus equipment inventory.',
                'destination_id' => 'equipment',
            ];
        }

        if (preg_match('/\b(?:schedule timeline|campus schedule|timeline)\b/i', $question) === 1
            || ($wantsNavigation && preg_match('/\bschedule\b/i', $question) === 1)) {
            return [
                'answer' => 'Open Schedule Timeline to view the campus schedule page.',
                'destination_id' => 'schedule',
            ];
        }

        if (preg_match('/\b(?:floor plan|campus map)\b/i', $question) === 1) {
            return [
                'answer' => 'Open the Campus Floor Plan to view the map page.',
                'destination_id' => 'floor_plan',
            ];
        }

        if (preg_match('/\b(?:notification center|notifications page)\b/i', $question) === 1
            || ($wantsNavigation && preg_match('/\bnotifications?\b/i', $question) === 1)) {
            return [
                'answer' => 'Open Notifications to review updates for your account.',
                'destination_id' => 'notifications',
            ];
        }

        if (preg_match('/\bwhat does pending mean\b|\bpending means\b/i', $question) === 1) {
            return [
                'answer' => 'Pending means a request is waiting for campus review. Open Reservations to view the reservation workflow.',
                'destination_id' => 'reservations',
            ];
        }

        if ($wantsNavigation && preg_match('/\b(?:help|support)\b/i', $question) === 1) {
            return [
                'answer' => 'Open Help and Support to browse the campus guidance pages.',
                'destination_id' => 'help',
            ];
        }

        return null;
    }

    private function localGreeting(string $question, string $name): ?string
    {
        if (preg_match('/^\s*(?:hello|hi|hey|good morning|good afternoon|good evening)\s*(?:[,!]\s*(?:there|how are you|how(?:\x27s| is) it going|what can you do|what can you help me with))?\s*[!.?]*$/i', $question) !== 1) {
            return null;
        }

        $hour = now()->hour;
        $greeting = match (true) {
            $hour >= 5 && $hour < 12 => 'Good morning',
            $hour >= 12 && $hour < 17 => 'Good afternoon',
            default => 'Good evening',
        };
        $firstName = collect(preg_split('/\s+/', trim($name)))->filter()->first() ?? 'there';

        return "{$greeting}, {$firstName}! I’m the CVR campus help assistant. I can answer general campus system questions and guide you to the right page. I can’t access private account records.";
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
