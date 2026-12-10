<?php

namespace App\Http\Controllers;

use App\Http\Requests\UpdateProfilePhotoRequest;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\View\View;
use Symfony\Component\HttpFoundation\Response;

class ProfileController extends Controller
{
    public function show(Request $request): View
    {
        $user = $request->user();

        if (! filled($user->sign_in_identifier)) {
            $user->forceFill(['sign_in_identifier' => $this->newSignInIdentifier()])->save();
        }

        $user->loadMissing('profilePhoto');

        return view('pages.profile', compact('user'));
    }

    public function photo(Request $request): Response
    {
        $profilePhoto = $request->user()->profilePhoto()->firstOrFail();
        $image = base64_decode($profilePhoto->photo_data, true);

        abort_if($image === false, 404);

        return response($image, 200, [
            'Content-Type' => $profilePhoto->mime_type,
            'Content-Disposition' => 'inline',
            'Cache-Control' => 'private, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function updatePhoto(UpdateProfilePhotoRequest $request): RedirectResponse
    {
        $file = $request->file('profile_photo');
        $request->user()->profilePhoto()->updateOrCreate([], [
            'mime_type' => $file->getMimeType(),
            'photo_data' => base64_encode($file->getContent()),
        ]);

        return redirect()->route('profile')->with('status', 'Your profile picture has been updated.');
    }

    private function newSignInIdentifier(): string
    {
        do {
            $identifier = Str::upper(Str::random(12));
        } while (User::query()->where('sign_in_identifier', $identifier)->exists());

        return $identifier;
    }
}
