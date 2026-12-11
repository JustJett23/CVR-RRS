<?php

namespace App\Http\Controllers;

use App\Http\Requests\DeleteBrowserPushSubscriptionRequest;
use App\Http\Requests\StoreBrowserPushSubscriptionRequest;
use App\Models\BrowserPushSubscription;
use App\Services\WebPushService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class BrowserPushSubscriptionController extends Controller
{
    public function store(StoreBrowserPushSubscriptionRequest $request, WebPushService $webPush): JsonResponse
    {
        abort_unless($webPush->isConfigured(), 503, 'Browser notifications are not configured yet.');

        $validated = $request->validated();
        $endpointParts = parse_url($validated['endpoint']);
        $host = Str::lower((string) ($endpointParts['host'] ?? ''));

        if (Str::lower((string) ($endpointParts['scheme'] ?? '')) !== 'https'
            || (int) ($endpointParts['port'] ?? 443) !== 443
            || isset($endpointParts['user'])
            || isset($endpointParts['pass'])
            || ! $this->isAllowedPushHost($host)) {
            throw ValidationException::withMessages([
                'endpoint' => 'This browser push provider is not supported.',
            ]);
        }

        $publicKey = $this->decodeBase64Url($validated['keys']['p256dh']);
        $authToken = $this->decodeBase64Url($validated['keys']['auth']);

        if (strlen($publicKey) !== 65 || $publicKey[0] !== "\x04" || strlen($authToken) !== 16) {
            throw ValidationException::withMessages([
                'subscription' => 'The browser returned invalid notification keys. Please try again.',
            ]);
        }

        $user = $request->user();
        $subscription = BrowserPushSubscription::query()->firstOrNew([
            'endpoint_hash' => hash('sha256', $validated['endpoint']),
        ]);
        $subscription->fill([
            'endpoint' => $validated['endpoint'],
            'public_key' => $validated['keys']['p256dh'],
            'auth_token' => $validated['keys']['auth'],
        ]);
        $subscription->user()->associate($user);
        $subscription->save();

        $preferences = $user->preferences ?? [];
        $preferences['push_notifications'] = true;
        $user->forceFill(['preferences' => $preferences])->save();

        return response()->json(['enabled' => true]);
    }

    public function destroy(DeleteBrowserPushSubscriptionRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $request->user()->browserPushSubscriptions()
            ->where('endpoint_hash', hash('sha256', $validated['endpoint']))
            ->delete();

        $hasSubscriptions = $request->user()->browserPushSubscriptions()->exists();

        if (! $hasSubscriptions) {
            $preferences = $request->user()->preferences ?? [];
            $preferences['push_notifications'] = false;
            $request->user()->forceFill(['preferences' => $preferences])->save();
        }

        return response()->json(['enabled' => $hasSubscriptions]);
    }

    private function isAllowedPushHost(string $host): bool
    {
        foreach ([
            'fcm.googleapis.com',
            'push.services.mozilla.com',
            'updates.push.services.mozilla.com',
            'web.push.apple.com',
        ] as $allowedHost) {
            if ($host === $allowedHost) {
                return true;
            }
        }

        return str_ends_with($host, '.notify.windows.com');
    }

    private function decodeBase64Url(string $encoded): string
    {
        $decoded = base64_decode(strtr($encoded, '-_', '+/').str_repeat('=', (4 - strlen($encoded) % 4) % 4), true);

        if (! is_string($decoded)) {
            throw ValidationException::withMessages([
                'subscription' => 'The browser returned invalid notification keys. Please try again.',
            ]);
        }

        return $decoded;
    }
}
