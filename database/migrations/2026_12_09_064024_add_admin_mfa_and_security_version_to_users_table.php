<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->unsignedBigInteger('security_version')->default(0);
            $table->text('admin_mfa_secret')->nullable();
            $table->timestamp('admin_mfa_confirmed_at')->nullable();
            $table->unsignedBigInteger('admin_mfa_last_counter')->nullable();
            $table->text('admin_mfa_recovery_codes')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'security_version',
                'admin_mfa_secret',
                'admin_mfa_confirmed_at',
                'admin_mfa_last_counter',
                'admin_mfa_recovery_codes',
            ]);
        });
    }
};
