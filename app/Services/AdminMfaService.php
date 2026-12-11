<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use LogicException;

class AdminMfaService
{
    private const int PERIOD_SECONDS = 30;

    private const int DIGITS = 6;

    private const int SECRET_BYTES = 20;

    public function generateSecret(): string
    {
        return $this->base32Encode(random_bytes(self::SECRET_BYTES));
    }

    public function provisioningUri(User $user, string $secret): string
    {
        $issuer = (string) config('app.name');
        $label = rawurlencode($issuer.':'.ucfirst($user->role).' account');

        return 'otpauth://totp/'.$label.'?'.http_build_query([
            'secret' => $secret,
            'issuer' => $issuer,
            'algorithm' => 'SHA1',
            'digits' => self::DIGITS,
            'period' => self::PERIOD_SECONDS,
        ], '', '&', PHP_QUERY_RFC3986);
    }

    /** @return array<int, string> */
    public function generateRecoveryCodes(): array
    {
        return array_map(static function (): string {
            $code = Str::upper(bin2hex(random_bytes(6)));

            return implode('-', str_split($code, 4));
        }, range(1, 8));
    }

    /**
     * @param  array<int, string>  $codes
     * @return array<int, string>
     */
    public function hashRecoveryCodes(array $codes): array
    {
        return array_map(fn (string $code): string => $this->recoveryCodeDigest(str_replace('-', '', $code)), $codes);
    }

    public function verifySetupCode(string $secret, string $code): bool
    {
        return $this->setupCounter($secret, $code) !== null;
    }

    public function setupCounter(string $secret, string $code): ?int
    {
        return $this->matchingCounter($secret, $code, intdiv(now()->timestamp, self::PERIOD_SECONDS));
    }

    public function verifyAndConsumeCode(User $user, string $code): bool
    {
        return DB::transaction(function () use ($user, $code): bool {
            $lockedUser = User::query()->lockForUpdate()->find($user->getKey());

            if ($lockedUser === null || ! is_string($lockedUser->admin_mfa_secret) || $lockedUser->admin_mfa_secret === '') {
                return false;
            }

            $counter = $this->matchingCounter(
                $lockedUser->admin_mfa_secret,
                $code,
                intdiv(now()->timestamp, self::PERIOD_SECONDS),
            );

            if ($counter === null || $counter <= (int) ($lockedUser->admin_mfa_last_counter ?? -1)) {
                return false;
            }

            $lockedUser->forceFill(['admin_mfa_last_counter' => $counter])->save();

            return true;
        });
    }

    public function verifyAndConsumeRecoveryCode(User $user, string $code): bool
    {
        $normalizedCode = strtoupper(preg_replace('/[^a-f0-9]/i', '', $code) ?? '');

        if (strlen($normalizedCode) !== 12) {
            return false;
        }

        return DB::transaction(function () use ($user, $normalizedCode): bool {
            $lockedUser = User::query()->lockForUpdate()->find($user->getKey());

            if ($lockedUser === null || ! is_array($lockedUser->admin_mfa_recovery_codes)) {
                return false;
            }

            $recoveryCodes = $lockedUser->admin_mfa_recovery_codes;

            foreach ($recoveryCodes as $index => $hashedCode) {
                $matches = is_string($hashedCode)
                    && (str_starts_with($hashedCode, 'hmac-sha256:')
                        ? hash_equals($hashedCode, $this->recoveryCodeDigest($normalizedCode))
                        : Hash::check($normalizedCode, $hashedCode));

                if ($matches) {
                    unset($recoveryCodes[$index]);
                    $lockedUser->forceFill([
                        'admin_mfa_recovery_codes' => array_values($recoveryCodes),
                    ])->save();

                    return true;
                }
            }

            return false;
        });
    }

    private function recoveryCodeDigest(string $code): string
    {
        $key = config('app.key');

        if (! is_string($key) || $key === '') {
            throw new LogicException('APP_KEY must be configured to protect recovery codes.');
        }

        return 'hmac-sha256:'.hash_hmac('sha256', $code, $key);
    }

    private function matchingCounter(string $secret, string $code, int $currentCounter): ?int
    {
        if (preg_match('/^\d{6}$/', $code) !== 1) {
            return null;
        }

        $key = $this->base32Decode($secret);

        if ($key === '') {
            return null;
        }

        foreach ([-1, 0, 1] as $window) {
            $counter = $currentCounter + $window;

            if ($counter < 0) {
                continue;
            }

            $binaryCounter = pack('N2', intdiv($counter, 0x100000000), $counter % 0x100000000);
            $hash = hash_hmac('sha1', $binaryCounter, $key, true);
            $offset = ord($hash[19]) & 0x0F;
            $truncated = ((ord($hash[$offset]) & 0x7F) << 24)
                | ((ord($hash[$offset + 1]) & 0xFF) << 16)
                | ((ord($hash[$offset + 2]) & 0xFF) << 8)
                | (ord($hash[$offset + 3]) & 0xFF);
            $expectedCode = str_pad((string) ($truncated % (10 ** self::DIGITS)), self::DIGITS, '0', STR_PAD_LEFT);

            if (hash_equals($expectedCode, $code)) {
                return $counter;
            }
        }

        return null;
    }

    private function base32Encode(string $value): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $bits = '';

        foreach (str_split($value) as $character) {
            $bits .= str_pad(decbin(ord($character)), 8, '0', STR_PAD_LEFT);
        }

        $encoded = '';

        foreach (str_split($bits, 5) as $chunk) {
            $encoded .= $alphabet[bindec(str_pad($chunk, 5, '0'))];
        }

        return $encoded;
    }

    private function base32Decode(string $value): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $bits = '';

        foreach (str_split(strtoupper(rtrim($value, '='))) as $character) {
            $index = strpos($alphabet, $character);

            if ($index === false) {
                return '';
            }

            $bits .= str_pad(decbin($index), 5, '0', STR_PAD_LEFT);
        }

        $decoded = '';

        foreach (str_split($bits, 8) as $chunk) {
            if (strlen($chunk) === 8) {
                $decoded .= chr(bindec($chunk));
            }
        }

        return $decoded;
    }
}
