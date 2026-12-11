<?php

namespace App\Services;

use App\Models\BrowserPushSubscription;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use OpenSSLAsymmetricKey;
use RuntimeException;
use Throwable;

class WebPushService
{
    private const SUBJECT_PUBLIC_KEY_PREFIX = "\x30\x59\x30\x13\x06\x07\x2A\x86\x48\xCE\x3D\x02\x01\x06\x08\x2A\x86\x48\xCE\x3D\x03\x01\x07\x03\x42\x00";

    public function isConfigured(): bool
    {
        try {
            $publicKey = $this->decodeBase64Url($this->publicKey());
            $privateKey = $this->privateKey();
            $details = openssl_pkey_get_details($privateKey);

            return strlen($publicKey) === 65
                && $publicKey[0] === "\x04"
                && is_array($details)
                && hash_equals($publicKey, $this->publicKeyBytes($details['key']));
        } catch (Throwable) {
            return false;
        }
    }

    public function publicKey(): string
    {
        return (string) config('webpush.vapid_public_key', '');
    }

    public function send(User $user, UserNotification $notification): void
    {
        if (! $this->isConfigured() || ! filter_var($user->preferences['push_notifications'] ?? false, FILTER_VALIDATE_BOOL)) {
            return;
        }

        $payload = json_encode([
            'title' => $notification->title,
            'body' => mb_substr((string) $notification->message, 0, 350),
            'url' => '/notifications',
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);

        foreach ($user->browserPushSubscriptions()->get() as $subscription) {
            try {
                $encryptedPayload = $this->encryptPayload($subscription, $payload);
                $response = Http::withOptions(['allow_redirects' => false])
                    ->connectTimeout(2)
                    ->timeout(4)
                    ->withHeaders([
                        'Authorization' => $this->authorizationHeader($subscription->endpoint),
                        'TTL' => '86400',
                        'Content-Encoding' => 'aes128gcm',
                    ])
                    ->withBody($encryptedPayload, 'application/octet-stream')
                    ->send('POST', $subscription->endpoint);

                if (in_array($response->status(), [404, 410], true)) {
                    $subscription->delete();

                    continue;
                }

                if (! $response->successful()) {
                    Log::warning('A browser push notification was rejected by the push service.', [
                        'user_id' => $user->getKey(),
                        'subscription_id' => $subscription->getKey(),
                        'status' => $response->status(),
                    ]);
                }
            } catch (Throwable $exception) {
                Log::warning('A browser push notification could not be delivered.', [
                    'user_id' => $user->getKey(),
                    'subscription_id' => $subscription->getKey(),
                    'error_type' => $exception::class,
                ]);
            }
        }
    }

    private function encryptPayload(BrowserPushSubscription $subscription, string $payload): string
    {
        $clientPublicKey = $this->decodeBase64Url($subscription->public_key);
        $authSecret = $this->decodeBase64Url($subscription->auth_token);

        if (strlen($clientPublicKey) !== 65 || $clientPublicKey[0] !== "\x04" || strlen($authSecret) !== 16) {
            throw new RuntimeException('The browser push subscription contains invalid keys.');
        }

        $clientPublicPem = "-----BEGIN PUBLIC KEY-----\n"
            .chunk_split(base64_encode(self::SUBJECT_PUBLIC_KEY_PREFIX.$clientPublicKey), 64, "\n")
            ."-----END PUBLIC KEY-----\n";
        $clientKey = openssl_pkey_get_public($clientPublicPem);
        $ephemeralKey = openssl_pkey_new([
            'curve_name' => 'prime256v1',
            'private_key_type' => OPENSSL_KEYTYPE_EC,
        ]);

        if ($clientKey === false || $ephemeralKey === false) {
            throw new RuntimeException('The browser push encryption keys could not be created.');
        }

        $ephemeralDetails = openssl_pkey_get_details($ephemeralKey);

        if (! is_array($ephemeralDetails)) {
            throw new RuntimeException('The browser push encryption key could not be read.');
        }

        $serverPublicKey = $this->publicKeyBytes($ephemeralDetails['key']);
        $sharedSecret = openssl_pkey_derive($clientKey, $ephemeralKey, 32);

        if (! is_string($sharedSecret)) {
            throw new RuntimeException('The browser push shared secret could not be derived.');
        }

        $keyPrk = hash_hmac('sha256', $sharedSecret, $authSecret, true);
        $keyInfo = "WebPush: info\x00".$clientPublicKey.$serverPublicKey;
        $inputKeyMaterial = $this->hkdfExpand($keyPrk, $keyInfo, 32);
        $salt = random_bytes(16);
        $contentPrk = hash_hmac('sha256', $inputKeyMaterial, $salt, true);
        $contentEncryptionKey = $this->hkdfExpand($contentPrk, "Content-Encoding: aes128gcm\x00", 16);
        $nonce = $this->hkdfExpand($contentPrk, "Content-Encoding: nonce\x00", 12);
        $tag = '';
        $ciphertext = openssl_encrypt($payload."\x02", 'aes-128-gcm', $contentEncryptionKey, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);

        if (! is_string($ciphertext)) {
            throw new RuntimeException('The browser push payload could not be encrypted.');
        }

        return $salt.pack('N', 4096).chr(strlen($serverPublicKey)).$serverPublicKey.$ciphertext.$tag;
    }

    private function authorizationHeader(string $endpoint): string
    {
        $endpointParts = parse_url($endpoint);
        $host = $endpointParts['host'] ?? null;
        $scheme = $endpointParts['scheme'] ?? null;

        if (! is_string($host) || $scheme !== 'https') {
            throw new RuntimeException('The browser push endpoint is invalid.');
        }

        $audience = 'https://'.$host;

        if (isset($endpointParts['port']) && $endpointParts['port'] !== 443) {
            $audience .= ':'.$endpointParts['port'];
        }

        $issuedAt = time();
        $header = $this->base64UrlEncode(json_encode(['typ' => 'JWT', 'alg' => 'ES256'], JSON_THROW_ON_ERROR));
        $claims = $this->base64UrlEncode(json_encode([
            'aud' => $audience,
            'exp' => $issuedAt + 43200,
            'sub' => (string) config('webpush.vapid_subject'),
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
        $unsignedToken = $header.'.'.$claims;
        $signature = '';

        if (! openssl_sign($unsignedToken, $signature, $this->privateKey(), OPENSSL_ALGO_SHA256)) {
            throw new RuntimeException('The browser push authorization could not be signed.');
        }

        $token = $unsignedToken.'.'.$this->base64UrlEncode($this->derSignatureToJose($signature));

        return 'vapid t='.$token.', k='.$this->publicKey();
    }

    private function privateKey(): OpenSSLAsymmetricKey
    {
        $configuredKey = (string) config('webpush.vapid_private_key', '');
        $decodedKey = base64_decode($configuredKey, true);
        $key = openssl_pkey_get_private(is_string($decodedKey) ? $decodedKey : $configuredKey);

        if ($key === false) {
            throw new RuntimeException('The browser push private key is invalid.');
        }

        return $key;
    }

    private function publicKeyBytes(string $pem): string
    {
        $encodedKey = preg_replace('/-----[^-]+-----|\s+/', '', $pem);
        $der = is_string($encodedKey) ? base64_decode($encodedKey, true) : false;
        $publicKey = is_string($der) ? substr($der, -65) : '';

        if (strlen($publicKey) !== 65 || $publicKey[0] !== "\x04") {
            throw new RuntimeException('A browser push public key is invalid.');
        }

        return $publicKey;
    }

    private function decodeBase64Url(string $encoded): string
    {
        if (preg_match('/^[A-Za-z0-9_-]+$/', $encoded) !== 1) {
            throw new RuntimeException('A browser push key is not valid base64url.');
        }

        $decoded = base64_decode(strtr($encoded, '-_', '+/').str_repeat('=', (4 - strlen($encoded) % 4) % 4), true);

        if (! is_string($decoded)) {
            throw new RuntimeException('A browser push key could not be decoded.');
        }

        return $decoded;
    }

    private function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    private function hkdfExpand(string $pseudoRandomKey, string $info, int $length): string
    {
        $output = '';
        $previousBlock = '';
        $blockNumber = 1;

        while (strlen($output) < $length) {
            $previousBlock = hash_hmac('sha256', $previousBlock.$info.chr($blockNumber), $pseudoRandomKey, true);
            $output .= $previousBlock;
            $blockNumber++;
        }

        return substr($output, 0, $length);
    }

    private function derSignatureToJose(string $signature): string
    {
        if (($signature[0] ?? '') !== "\x30") {
            throw new RuntimeException('The browser push signature is invalid.');
        }

        $offset = 2;

        if ((ord($signature[1]) & 0x80) !== 0) {
            $offset += (ord($signature[1]) & 0x7F);
        }

        return $this->readDerInteger($signature, $offset).$this->readDerInteger($signature, $offset);
    }

    private function readDerInteger(string $signature, int &$offset): string
    {
        if (($signature[$offset] ?? '') !== "\x02") {
            throw new RuntimeException('The browser push signature is invalid.');
        }

        $length = ord($signature[$offset + 1] ?? "\x00");
        $offset += 2;

        if (($length & 0x80) !== 0) {
            $lengthBytes = $length & 0x7F;
            $length = 0;

            for ($index = 0; $index < $lengthBytes; $index++) {
                $length = ($length << 8) | ord($signature[$offset++]);
            }
        }

        $integer = ltrim(substr($signature, $offset, $length), "\x00");
        $offset += $length;

        if (strlen($integer) > 32) {
            throw new RuntimeException('The browser push signature is too long.');
        }

        return str_pad($integer, 32, "\x00", STR_PAD_LEFT);
    }
}
