<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class RegistrationVerificationCodeNotification extends Notification
{
    public function __construct(public string $code) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your Campus Venue Engine registration code')
            ->greeting('Confirm your campus email')
            ->line('Use this one-time code to finish setting up your student account:')
            ->line($this->code)
            ->line('This code expires in 10 minutes and can only be used once.')
            ->line('If you did not start this registration, you can ignore this email.');
    }

    public function toArray(object $notifiable): array
    {
        return [];
    }
}
