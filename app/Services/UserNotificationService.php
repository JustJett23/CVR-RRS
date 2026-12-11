<?php

namespace App\Services;

use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Support\Facades\DB;

class UserNotificationService
{
    public function __construct(private readonly WebPushService $webPush) {}

    /** @param array<string, mixed> $data */
    public function send(User $user, string $type, string $title, string $message, array $data = []): ?UserNotification
    {
        $preferences = $user->preferences ?? [];
        $preferenceKey = str_starts_with($type, 'equipment_request.') ? 'equipment_updates' : 'reservation_updates';
        $inAppEnabled = ! array_key_exists('in_app_notifications', $preferences)
            || filter_var($preferences['in_app_notifications'], FILTER_VALIDATE_BOOL);
        $pushEnabled = filter_var($preferences['push_notifications'] ?? false, FILTER_VALIDATE_BOOL);

        if ((isset($preferences[$preferenceKey]) && ! filter_var($preferences[$preferenceKey], FILTER_VALIDATE_BOOL))
            || (! $inAppEnabled && ! $pushEnabled)) {
            return null;
        }

        $notification = $user->userNotifications()->make([
            'type' => $type,
            'title' => $title,
            'message' => $message,
            'data' => $data,
        ]);

        if (! $inAppEnabled) {
            DB::afterCommit(fn () => $this->webPush->send($user, $notification));

            return null;
        }

        $notification->save();

        if ($pushEnabled) {
            DB::afterCommit(fn () => $this->webPush->send($user, $notification));
        }

        return $notification;
    }
}
