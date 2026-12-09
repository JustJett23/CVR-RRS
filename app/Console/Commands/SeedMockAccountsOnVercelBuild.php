<?php

namespace App\Console\Commands;

use Database\Seeders\MockAccountsSeeder;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('mock-accounts:seed-on-vercel-build')]
#[Description('Seed mock accounts only when explicitly enabled for the production Vercel build')]
class SeedMockAccountsOnVercelBuild extends Command
{
    public function handle(): int
    {
        if (
            config('mock_accounts.vercel_environment') !== 'production'
            || ! config('mock_accounts.seed_on_vercel_build')
        ) {
            return self::SUCCESS;
        }

        return $this->call('db:seed', [
            '--class' => MockAccountsSeeder::class,
            '--force' => true,
        ]);
    }
}
