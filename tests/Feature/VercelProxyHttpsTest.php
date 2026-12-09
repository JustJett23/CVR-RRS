<?php

namespace Tests\Feature;

use Illuminate\Http\Middleware\TrustProxies;
use Tests\TestCase;

class VercelProxyHttpsTest extends TestCase
{
    public function test_vercel_https_proxy_generates_secure_asset_urls(): void
    {
        $originalVercel = getenv('VERCEL');
        $originalServerValue = $_SERVER['VERCEL'] ?? null;
        $originalEnvironmentValue = $_ENV['VERCEL'] ?? null;

        putenv('VERCEL=1');
        $_SERVER['VERCEL'] = '1';
        $_ENV['VERCEL'] = '1';

        try {
            $this->refreshApplication();

            $this->withServerVariables([
                'REMOTE_ADDR' => '203.0.113.10',
                'HTTP_X_FORWARDED_PROTO' => 'https',
            ])->get('/')
                ->assertOk()
                ->assertSee('href="https://127.0.0.1:8000/build/assets/', false)
                ->assertSee('src="https://127.0.0.1:8000/assets/npc/npc-seal.png"', false);
        } finally {
            if ($originalVercel === false) {
                putenv('VERCEL');
            } else {
                putenv('VERCEL='.$originalVercel);
            }

            if ($originalServerValue === null) {
                unset($_SERVER['VERCEL']);
            } else {
                $_SERVER['VERCEL'] = $originalServerValue;
            }

            if ($originalEnvironmentValue === null) {
                unset($_ENV['VERCEL']);
            } else {
                $_ENV['VERCEL'] = $originalEnvironmentValue;
            }

            TrustProxies::flushState();
        }
    }
}
