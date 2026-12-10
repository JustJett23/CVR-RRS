<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('sign_in_identifier', 16)->nullable()->unique();
        });

        Schema::create('user_profile_photos', function (Blueprint $table): void {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->string('mime_type', 32);
            $table->longText('photo_data');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_profile_photos');

        Schema::table('users', function (Blueprint $table): void {
            $table->dropUnique(['sign_in_identifier']);
            $table->dropColumn('sign_in_identifier');
        });
    }
};
