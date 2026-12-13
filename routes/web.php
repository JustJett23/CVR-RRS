<?php

use App\Http\Controllers\AccountMfaController;
use App\Http\Controllers\Api\EquipmentInventoryController;
use App\Http\Controllers\Api\EquipmentRequestController;
use App\Http\Controllers\Api\HelpAssistantController;
use App\Http\Controllers\Api\ReservationController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BrowserPushSubscriptionController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\InsightsController;
use App\Http\Controllers\PasswordResetController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\RegistrationController;
use App\Http\Controllers\ReservationDirectionsController;
use App\Http\Controllers\RoomDirectoryController;
use App\Http\Controllers\RoomManagementController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\StudentRosterController;
use App\Http\Controllers\UserManagementController;
use App\Models\Equipment;
use App\Models\EquipmentRequest;
use App\Models\Reservation;
use App\Models\Room;
use App\Models\UserNotification;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use Illuminate\View\View;

Route::post('/rooms', [RoomManagementController::class, 'store'])
    ->middleware(['auth', 'active', 'security.version'])
    ->name('rooms.store');

Route::get('/', function (): RedirectResponse|Response {
    if (Auth::check()) {
        return redirect()->route('dashboard');
    }

    return response()->view('landing');
})->name('home');
Route::get('/landing', function (): Response {
    return response()
        ->view('landing')
        ->header('Cache-Control', 'public, max-age=300, must-revalidate')
        ->header('Vercel-CDN-Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
})->name('landing');
Route::get('/directions/{reservation}', ReservationDirectionsController::class)
    ->middleware('signed')
    ->name('reservations.directions');
Route::get('/login', [AuthController::class, 'create'])->middleware('guest')->name('login');
Route::post('/login', [AuthController::class, 'store'])->middleware(['guest', 'throttle:login'])->name('login.store');
Route::post('/login/verify-id', [AuthController::class, 'verifyId'])->middleware(['guest', 'throttle:id-verification'])->name('login.verify-id');
Route::get('/admin/mfa/setup', [AuthController::class, 'adminMfaSetup'])->middleware('guest')->name('admin.mfa.setup');
Route::post('/admin/mfa/setup', [AuthController::class, 'confirmAdminMfaSetup'])->middleware(['guest', 'throttle:6,1'])->name('admin.mfa.setup.confirm');
Route::get('/admin/mfa/challenge', [AuthController::class, 'adminMfaChallenge'])->middleware('guest')->name('admin.mfa.challenge');
Route::post('/admin/mfa/challenge', [AuthController::class, 'verifyAdminMfaChallenge'])->middleware(['guest', 'throttle:6,1'])->name('admin.mfa.challenge.verify');
Route::get('/forgot-password', [PasswordResetController::class, 'create'])->name('password.request');
Route::post('/forgot-password/sign-out', [PasswordResetController::class, 'signOutForRecovery'])
    ->middleware('auth')
    ->name('password.recovery.sign-out');

Route::middleware('guest')->group(function (): void {
    Route::get('/login/code', [AuthController::class, 'passwordlessCodeForm'])->name('login.code');
    Route::post('/login/scan/resolve', [AuthController::class, 'resolveScannedStudentId'])
        ->middleware('throttle:8,1')
        ->name('login.scan.resolve');
    Route::post('/login/code', [AuthController::class, 'sendPasswordlessCode'])
        ->middleware('throttle:5,1')
        ->name('login.code.send');
    Route::post('/login/code/verify', [AuthController::class, 'verifyPasswordlessCode'])
        ->middleware('throttle:10,1')
        ->name('login.code.verify');
    Route::get('/register', [RegistrationController::class, 'create'])->name('register');
    Route::post('/register', [RegistrationController::class, 'store'])->middleware('throttle:5,1')->name('register.store');
    Route::get('/register/verify', [RegistrationController::class, 'verifyForm'])->name('register.verify');
    Route::post('/register/verify', [RegistrationController::class, 'verify'])->middleware('throttle:10,1')->name('register.verify.store');
    Route::post('/forgot-password/code', [PasswordResetController::class, 'sendCode'])
        ->middleware('throttle:5,1')
        ->name('password.email');
    Route::post('/forgot-password/verify-code', [PasswordResetController::class, 'verifyCode'])
        ->middleware('throttle:10,1')
        ->name('password.code.verify');
    Route::post('/forgot-password/reset', [PasswordResetController::class, 'reset'])
        ->middleware('throttle:10,1')
        ->name('password.update');
});

Route::middleware(['auth', 'active', 'security.version'])->group(function (): void {
    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');
    Route::get('/profile', [ProfileController::class, 'show'])->name('profile');
    Route::get('/profile/photo', [ProfileController::class, 'photo'])->name('profile.photo');
    Route::post('/profile/photo', [ProfileController::class, 'updatePhoto'])->middleware('throttle:10,1')->name('profile.photo.update');
    Route::post('/logout', [AuthController::class, 'destroy'])->name('logout');
    Route::post('/notifications/{notification}/read', function (UserNotification $notification): RedirectResponse {
        abort_unless($notification->user_id === Auth::id(), 403);

        $notification->update(['read_at' => now()]);

        return back();
    })->name('notifications.read');
    Route::get('/notifications', function (): View {
        return view('pages.notifications', [
            'notifications' => Auth::user()->userNotifications()->latest()->paginate(20),
        ]);
    })->name('notifications.index');
    Route::get('/dashboard/rooms', [DashboardController::class, 'rooms'])->name('dashboard.rooms');
    Route::get('/dashboard/floor-plan-data', [DashboardController::class, 'floorPlanData'])->name('dashboard.floor-plan-data');
    Route::get('/floor-plan', [DashboardController::class, 'floorPlan'])->name('floor-plan');
    Route::post('/help/ask', [HelpAssistantController::class, 'ask'])
        ->middleware('throttle:6,1')
        ->name('help.ask.compat');

    Route::middleware('throttle:api')->prefix('api')->name('api.')->group(function (): void {
        Route::get('/reservations', [ReservationController::class, 'index'])->name('reservations.index');
        Route::post('/reservations', [ReservationController::class, 'store'])->name('reservations.store');
        Route::get('/reservations/{reservation}', [ReservationController::class, 'show'])->name('reservations.show');
        Route::put('/reservations/{reservation}', [ReservationController::class, 'update'])->name('reservations.update');
        Route::post('/reservations/{reservation}/cancel', [ReservationController::class, 'cancel'])->name('reservations.cancel');
        Route::post('/reservations/{reservation}/review', [ReservationController::class, 'decide'])->name('reservations.review');
        Route::get('/rooms', [RoomDirectoryController::class, 'data'])->name('rooms.index');
        Route::post('/help/ask', [HelpAssistantController::class, 'ask'])
            ->middleware('throttle:6,1')
            ->name('help.ask');
        Route::get('/activity-logs/help-assistant', [InsightsController::class, 'moreHelpAssistantActivity'])->name('activity-logs.help-assistant');
        Route::get('/equipment', [EquipmentInventoryController::class, 'index'])->name('equipment.index');
        Route::get('/equipment/{equipment}', [EquipmentInventoryController::class, 'show'])->name('equipment.show');
        Route::post('/equipment', [EquipmentInventoryController::class, 'store'])->name('equipment.store');
        Route::put('/equipment/{equipment}', [EquipmentInventoryController::class, 'update'])->name('equipment.update');
        Route::get('/equipment-requests', [EquipmentRequestController::class, 'index'])->name('equipment-requests.index');
        Route::post('/equipment-requests', [EquipmentRequestController::class, 'store'])->name('equipment-requests.store');
        Route::get('/equipment-requests/{equipmentRequest}', [EquipmentRequestController::class, 'show'])->name('equipment-requests.show');
        Route::put('/equipment-requests/{equipmentRequest}', [EquipmentRequestController::class, 'update'])->name('equipment-requests.update');
        Route::post('/equipment-requests/{equipmentRequest}/cancel', [EquipmentRequestController::class, 'cancel'])->name('equipment-requests.cancel');
        Route::post('/equipment-requests/{equipmentRequest}/review', [EquipmentRequestController::class, 'review'])->name('equipment-requests.review');
        Route::post('/equipment-requests/{equipmentRequest}/release', [EquipmentRequestController::class, 'release'])->name('equipment-requests.release');
        Route::post('/equipment-requests/{equipmentRequest}/return', [EquipmentRequestController::class, 'returnEquipment'])->name('equipment-requests.return');
    });

    Route::get('/rooms', [RoomDirectoryController::class, 'index'])->name('rooms');
    Route::get('/reservations', function (): View {
        $rooms = Room::query()
            ->reservable()
            ->select(['id', 'floor_id', 'code', 'name'])
            ->where('status', 'active')
            ->with('floor:id,number')
            ->orderBy('code')
            ->get();

        return view('pages.reservations', [
            'rooms' => $rooms,
            'isReservationReviewer' => in_array(Auth::user()->role, ['admin', 'creator'], true),
            'isStudentReservationRequest' => Auth::user()->role === 'student',
        ]);
    })->name('reservations');
    Route::view('/schedule', 'pages.schedule')->name('schedule');
    Route::view('/availability', 'pages.availability')->name('availability');
    Route::get('/equipment', function (): View {
        $user = Auth::user();
        $isEquipmentReviewer = in_array($user->role, ['admin', 'creator'], true);
        $canRequestEquipment = in_array($user->role, ['student', 'organization_leader', 'org_leader', 'professor', 'faculty', 'staff'], true);

        return view('pages.equipment', [
            'equipment' => Equipment::query()->where('status', 'active')->orderBy('category')->orderBy('name')->get(),
            'canManageEquipment' => $isEquipmentReviewer,
            'canRequestEquipment' => $canRequestEquipment,
            'reservations' => Reservation::query()
                ->where('user_id', $user->getKey())
                ->where('status', 'approved')
                ->where('starts_at', '>', now())
                ->when($user->role === 'student', fn ($query) => $query->whereNotNull('faculty_name'))
                ->with('room')
                ->orderBy('starts_at')
                ->get(),
            'equipmentRequests' => EquipmentRequest::query()
                ->with(['equipment', 'reservation.room'])
                ->when(! $isEquipmentReviewer, fn ($query) => $query->where('requested_by', $user->getKey()))
                ->latest()
                ->limit(20)
                ->get(),
        ]);
    })->name('equipment');
    Route::get('/equipment-requests', function (): View {
        abort_unless(in_array(Auth::user()->role, ['admin', 'creator'], true), 404);

        $requests = EquipmentRequest::query()
            ->with(['equipment', 'reservation.room.floor.building'])
            ->latest()
            ->limit(20)
            ->get();

        return view('pages.equipment-requests', [
            'requests' => $requests,
            'equipment' => Equipment::query()->where('status', 'active')->orderBy('name')->get(),
            'reservations' => collect(),
            'isEquipmentReviewer' => true,
            'canSubmitEquipmentRequests' => false,
        ]);
    })->name('equipment-requests');
    Route::get('/reports', [InsightsController::class, 'reports'])->name('reports');
    Route::get('/activity-logs', [InsightsController::class, 'activityLogs'])->name('activity-logs');
    Route::get('/settings', [SettingsController::class, 'edit'])->name('settings');
    Route::put('/settings', [SettingsController::class, 'update'])->name('settings.update');
    Route::put('/settings/password', [SettingsController::class, 'updatePassword'])
        ->middleware('throttle:6,1')
        ->name('settings.password.update');
    Route::post('/settings/mfa/setup', [AccountMfaController::class, 'begin'])
        ->middleware('throttle:6,1')
        ->name('settings.mfa.begin');
    Route::get('/settings/mfa/setup', [AccountMfaController::class, 'setup'])->name('settings.mfa.setup');
    Route::post('/settings/mfa/setup/confirm', [AccountMfaController::class, 'confirm'])
        ->middleware('throttle:6,1')
        ->name('settings.mfa.confirm');
    Route::delete('/settings/mfa', [AccountMfaController::class, 'disable'])
        ->middleware('throttle:6,1')
        ->name('settings.mfa.disable');
    Route::post('/browser-push-subscriptions', [BrowserPushSubscriptionController::class, 'store'])
        ->middleware('throttle:10,1')
        ->name('browser-push-subscriptions.store');
    Route::delete('/browser-push-subscriptions', [BrowserPushSubscriptionController::class, 'destroy'])
        ->middleware('throttle:10,1')
        ->name('browser-push-subscriptions.destroy');
    Route::get('/admin/student-roster', [StudentRosterController::class, 'index'])->name('student-roster.index');
    Route::post('/admin/student-roster', [StudentRosterController::class, 'import'])
        ->middleware('throttle:5,1')
        ->name('student-roster.import');
    Route::get('/admin/student-roster/template', [StudentRosterController::class, 'template'])->name('student-roster.template');
    Route::get('/admin/users', [UserManagementController::class, 'index'])->name('admin.users.index');
    Route::get('/admin/users/{user}/edit', [UserManagementController::class, 'edit'])->name('admin.users.edit');
    Route::put('/admin/users/{user}', [UserManagementController::class, 'update'])->name('admin.users.update');
    Route::view('/help', 'pages.help')->name('help');
    Route::view('/help/chatbot', 'pages.chatbot')->name('help.chatbot');
    Route::view('/help/reservation-steps', 'pages.reservation-steps')->name('help.reservation-steps');
});
