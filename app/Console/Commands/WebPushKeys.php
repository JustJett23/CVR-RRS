<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use RuntimeException;

#[Signature('webpush:generate-keys')]
#[Description('Generate a VAPID key pair for browser push notifications')]
class WebPushKeys extends Command
{
    public function handle(): int
    {
        $key = openssl_pkey_new([
            'curve_name' => 'prime256v1',
            'private_key_type' => OPENSSL_KEYTYPE_EC,
        ]);

        if ($key === false || ! openssl_pkey_export($key, $privateKey)) {
            throw new RuntimeException('A VAPID key pair could not be generated.');
        }

        $details = openssl_pkey_get_details($key);
        $encodedPublicKey = preg_replace('/-----[^-]+-----|\s+/', '', $details['key'] ?? '');
        $der = is_string($encodedPublicKey) ? base64_decode($encodedPublicKey, true) : false;
        $publicKey = is_string($der) ? substr($der, -65) : '';

        if (strlen($publicKey) !== 65 || $publicKey[0] !== "\x04") {
            throw new RuntimeException('The VAPID public key could not be read.');
        }

        $this->line('VAPID_PUBLIC_KEY='.rtrim(strtr(base64_encode($publicKey), '+/', '-_'), '='));
        $this->line('VAPID_PRIVATE_KEY='.base64_encode($privateKey));
        $this->warn('Store these values in your local environment and deployment secrets. Keep VAPID_PRIVATE_KEY secret.');

        return self::SUCCESS;
    }
}
