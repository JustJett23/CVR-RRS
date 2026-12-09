<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class MockAccountsSeeder extends Seeder
{
    /**
     * Seed mock accounts without overwriting existing accounts on repeated runs.
     */
    public function run(): void
    {
        /** @var list<array{name: string, email: string, role: string, password_key: string}> $accounts */
        $accounts = [
            [
                'name' => 'Mock Student',
                'email' => 'mock.student@cvr-rrs.test',
                'role' => 'student',
                'password_key' => 'student',
            ],
            [
                'name' => 'Mock Professor',
                'email' => 'mock.professor@cvr-rrs.test',
                'role' => 'creator',
                'password_key' => 'professor',
            ],
            [
                'name' => 'Mock Organization Leader',
                'email' => 'mock.orgleader@cvr-rrs.test',
                'role' => 'creator',
                'password_key' => 'org_leader',
            ],
            [
                'name' => 'Mock Admin',
                'email' => 'mock.admin@cvr-rrs.test',
                'role' => 'admin',
                'password_key' => 'admin',
            ],
            [
                'name' => 'Mock Owner',
                'email' => 'mock.owner@cvr-rrs.test',
                'role' => 'admin',
                'password_key' => 'owner',
            ],
        ];

        $configuredPasswords = config('mock_accounts.passwords', []);

        if (! is_array($configuredPasswords)) {
            throw new RuntimeException('Configure five unique mock account passwords before running this seeder.');
        }

        $accountPasswords = [];

        foreach ($accounts as $account) {
            $password = $configuredPasswords[$account['password_key']] ?? null;

            if (! is_string($password) || strlen($password) < 24) {
                throw new RuntimeException('Configure five unique mock account passwords of at least 24 characters before running this seeder.');
            }

            $accountPasswords[$account['password_key']] = $password;
        }

        if (count(array_unique(array_values($accountPasswords), SORT_STRING)) !== count($accounts)) {
            throw new RuntimeException('Each mock account must have a different password.');
        }

        DB::transaction(function () use ($accounts, $accountPasswords): void {
            foreach ($accounts as $account) {
                $password = $accountPasswords[$account['password_key']];
                $user = User::query()->firstOrCreate(
                    ['email_lookup' => User::emailLookup($account['email'])],
                    [
                        'name' => $account['name'],
                        'email' => $account['email'],
                        'password' => $password,
                        'role' => $account['role'],
                        'is_active' => true,
                    ],
                );

                if (
                    $user->name !== $account['name']
                    || $user->role !== $account['role']
                    || ! $user->is_active
                    || ! Hash::check($password, $user->password)
                ) {
                    throw new RuntimeException('A mock account conflicts with an existing account; no changes were committed.');
                }
            }
        });
    }
}
