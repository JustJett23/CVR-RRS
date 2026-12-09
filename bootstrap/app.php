<?php

use App\Http\Middleware\EnsureActiveUser;
use App\Http\Middleware\EnsureAdminSessionVersion;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )

    ->withMiddleware(function (Middleware $middleware): void {
        $trustedProxyConfiguration = (string) env('TRUSTED_PROXIES', '');

        if ($trustedProxyConfiguration === '' && env('VERCEL')) {
            $trustedProxyConfiguration = 'REMOTE_ADDR';
        }

        $trustedProxies = array_values(array_filter(array_map(
            'trim',
            explode(',', $trustedProxyConfiguration),
        ), static fn (string $proxy): bool => $proxy !== '' && $proxy !== '*'));

        $middleware->trustProxies(
            at: $trustedProxies ?: null,
            headers: Request::HEADER_X_FORWARDED_FOR |
                Request::HEADER_X_FORWARDED_PORT |
                Request::HEADER_X_FORWARDED_PROTO,
        );
        $middleware->trimStrings(except: [
            'new_password',
            'new_password_confirmation',
            'admin_password',
        ]);
        $middleware->web(append: [SecurityHeaders::class]);
        $middleware->alias([
            'active' => EnsureActiveUser::class,
            'security.version' => EnsureAdminSessionVersion::class,
        ]);
    })

    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
