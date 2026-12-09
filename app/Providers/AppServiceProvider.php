<?php

namespace App\Providers;

use App\Models\User;
use App\Services\NeonPostgresConnector;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\PostgresConnection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Password::defaults(static fn (): Password => Password::min(15)->max(128)->uncompromised());

        DB::extend('pgsql', static function (array $config, string $name): PostgresConnection {
            $connector = new NeonPostgresConnector;
            $config['name'] = $name;
            $config['prefix'] ??= '';

            return new PostgresConnection(
                $connector->connect($config),
                $config['database'],
                $config['prefix'] ?? '',
                $config
            );
        });

        Model::preventLazyLoading(! app()->isProduction());

        RateLimiter::for('login', static function (Request $request): array {
            $email = $request->input('email');
            $normalizedEmail = is_string($email) ? strtolower(trim($email)) : '';
            $emailKey = User::emailLookup($normalizedEmail);

            return [
                Limit::perMinute(10)->by('email:'.$emailKey),
                Limit::perMinute(30)->by('ip:'.$request->ip()),
            ];
        });

        RateLimiter::for('id-verification', static fn (Request $request): Limit => Limit::perMinute(5)->by($request->ip()));

        RateLimiter::for('api', static fn (Request $request): Limit => Limit::perMinute(60)->by((string) ($request->user()?->getAuthIdentifier() ?? $request->ip())));
    }
}
