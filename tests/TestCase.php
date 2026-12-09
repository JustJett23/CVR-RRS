<?php

namespace Tests;

use App\Models\User;
use Illuminate\Contracts\Auth\Authenticatable as UserContract;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    public function actingAs(UserContract $user, mixed $guard = null): static
    {
        parent::actingAs($user, $guard);

        if ($user instanceof User) {
            $this->withSession(['auth.security_version' => (int) $user->security_version]);
        }

        return $this;
    }
}
