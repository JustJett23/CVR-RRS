<?php

return [
    'vercel_environment' => env('VERCEL_ENV'),
    'seed_on_vercel_build' => filter_var(
        env('MOCK_ACCOUNTS_SEED_ON_VERCEL_BUILD', false),
        FILTER_VALIDATE_BOOLEAN,
    ),
    'passwords' => [
        'student' => env('MOCK_STUDENT_PASSWORD'),
        'professor' => env('MOCK_PROFESSOR_PASSWORD'),
        'org_leader' => env('MOCK_ORG_LEADER_PASSWORD'),
        'admin' => env('MOCK_ADMIN_PASSWORD'),
        'owner' => env('MOCK_OWNER_PASSWORD'),
    ],
];
