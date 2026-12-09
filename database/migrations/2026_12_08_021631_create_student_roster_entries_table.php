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
        Schema::create('student_roster_entries', function (Blueprint $table): void {
            $table->id();
            $table->text('student_number');
            $table->char('student_number_lookup', 64)->unique();
            $table->text('full_name');
            $table->text('campus_email');
            $table->char('campus_email_lookup', 64)->unique();
            $table->text('course')->nullable();
            $table->text('organization_name')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_roster_entries');
    }
};
