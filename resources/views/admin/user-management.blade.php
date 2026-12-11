<x-layouts.app title="CVR" page-title="User Management" current-page="user-management">
    <main id="main-content" class="dashboard page-content user-management-page" data-user-management>
        <x-page-title eyebrow="CAMPUS ACCOUNTS" title="User Management" description="Search the campus roster, then edit an account to update its profile, access, email, or password." />

        @if (session('status'))
            <div class="notice-panel" role="status">{{ session('status') }}</div>
        @endif

        <section class="user-management-panel" aria-label="User roster">
            <div class="content-panel-heading user-management-heading">
                <label class="filter-field user-search-field" for="user-roster-search">
                    <span>Search all user details</span>
                    <input id="user-roster-search" type="search" placeholder="Name, student number, course…" autocomplete="off" aria-describedby="user-search-help">
                    <small id="user-search-help">Results update as you type. Email stays masked in the roster.</small>
                </label>
            </div>

            <p class="user-roster-count" data-user-roster-count role="status" aria-live="polite">Showing {{ $totalUsers }} user accounts</p>

            <div class="user-roster-table-wrap" role="region" aria-label="User roster" tabindex="0">
                <table class="user-roster-table">
                    <caption class="sr-only">Campus user accounts with student details, masked email, preferences, and account status.</caption>
                    <thead class="user-roster-head">
                        <tr>
                            <th scope="col">Name</th>
                            <th scope="col">Course and organization</th>
                            <th scope="col">Contact details</th>
                            <th scope="col">Email</th>
                            <th scope="col">Password</th>
                            <th scope="col">Preferences</th>
                            <th scope="col">Role</th>
                            <th scope="col">Account</th>
                            <th scope="col">Dates</th>
                            <th scope="col"><span class="sr-only">Actions</span></th>
                        </tr>
                    </thead>
                    <tbody data-user-roster-rows>
                        @foreach ($users as $user)
                            <tr data-user-roster-row data-user-id="{{ $user['id'] }}" data-search="{{ $user['search'] }}">
                                <td class="user-roster-name">
                                    <strong data-user-name>{{ $user['name'] ?: 'Unnamed' }}</strong>
                                    <span data-user-student-number>User #{{ $user['id'] }} · Student no. {{ $user['student_number'] ?: '—' }}</span>
                                    <div class="user-roster-mobile-summary" aria-label="Additional account details">
                                        <span data-mobile-profile>{{ $user['course'] ?: '—' }} · {{ $user['organization_id'] ?: 'No organization' }}</span>
                                        <span data-mobile-account-overview>{{ $user['email_masked'] }} · {{ $user['email_status'] }} · {{ ucfirst($user['role']) }} · {{ $user['is_active'] ? 'Active' : 'Inactive' }}</span>
                                        <details class="user-mobile-details">
                                            <summary>More account details</summary>
                                            <dl class="user-mobile-details-grid">
                                                <div class="user-mobile-detail"><dt>Contact</dt><dd data-mobile-contact>{{ $user['contact_number'] ?: '—' }}</dd></div>
                                                <div class="user-mobile-detail"><dt>Emergency contact</dt><dd data-mobile-emergency>{{ $user['emergency_contact'] ?: '—' }}</dd></div>
                                                <div class="user-mobile-detail"><dt>Password</dt><dd aria-label="Password hidden">{{ $user['password_masked'] }}</dd></div>
                                                <div class="user-mobile-detail user-mobile-detail--wide"><dt>Preferences</dt><dd data-mobile-preferences>{{ $user['preference_summary'] }}</dd></div>
                                                <div class="user-mobile-detail"><dt>Added</dt><dd data-mobile-created>{{ $user['created_at'] }}</dd></div>
                                                <div class="user-mobile-detail"><dt>Updated</dt><dd data-mobile-updated>{{ $user['updated_at'] }}</dd></div>
                                            </dl>
                                        </details>
                                    </div>
                                </td>
                                <td class="user-roster-profile" data-label="Course and organization"><span data-user-course>{{ $user['course'] ?: '—' }}</span><small data-user-organization>{{ $user['organization_id'] ?: 'No organization' }}</small></td>
                                <td class="user-roster-contact" data-label="Contact details"><span><small>Phone:</small> <strong data-user-contact>{{ $user['contact_number'] ?: '—' }}</strong></span><span><small>Emergency:</small> <strong data-user-emergency-contact>{{ $user['emergency_contact'] ?: '—' }}</strong></span></td>
                                <td class="user-roster-email" data-label="Email"><span data-user-email>{{ $user['email_masked'] }}</span><small data-user-email-status>{{ $user['email_status'] }}</small></td>
                                <td class="user-roster-password" data-label="Password"><span aria-label="Password hidden">{{ $user['password_masked'] }}</span></td>
                                <td class="user-roster-preferences" data-label="Preferences" data-user-preferences>{{ $user['preference_summary'] }}</td>
                                <td data-label="Role" data-user-role>{{ ucfirst($user['role']) }}</td>
                                <td data-label="Account"><span class="user-status {{ $user['is_active'] ? 'is-active' : 'is-inactive' }}" data-user-status>{{ $user['is_active'] ? 'Active' : 'Inactive' }}</span></td>
                                <td class="user-roster-dates" data-label="Account dates"><span><small>Added</small> <strong data-user-created>{{ $user['created_at'] }}</strong></span><span><small>Updated</small> <strong data-user-updated>{{ $user['updated_at'] }}</strong></span></td>
                                <td class="user-roster-action">
                                    <button class="secondary-button user-edit-button" type="button" data-user-edit data-edit-url="{{ route('admin.users.edit', $user['id']) }}" data-update-url="{{ route('admin.users.update', $user['id']) }}" aria-label="Edit {{ $user['name'] ?: 'user '.$user['id'] }}">Edit</button>
                                </td>
                            </tr>
                        @endforeach
                        <tr data-user-no-results @if ($totalUsers > 0) hidden @endif>
                            <td colspan="10">{{ $totalUsers > 0 ? 'No users match this search.' : 'No user accounts are available.' }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>

        <dialog class="user-edit-dialog" data-user-edit-dialog aria-labelledby="user-edit-title">
            <form class="user-edit-form" data-user-edit-form>
                <div class="user-edit-heading">
                    <div>
                        <p class="eyebrow">Account details</p>
                        <h2 id="user-edit-title">Edit user</h2>
                    </div>
                    <button class="icon-button user-edit-close" type="button" data-user-edit-close aria-label="Close user editor">×</button>
                </div>

                <p class="user-edit-status" data-user-edit-status role="status" aria-live="polite"></p>

                <fieldset class="user-edit-fields" data-user-edit-fields disabled>
                    <legend class="sr-only">User details</legend>
                    <div class="user-edit-grid">
                        <label class="filter-field" for="managed-user-name"><span>Full name</span><input id="managed-user-name" name="name" autocomplete="name" required></label>
                        <label class="filter-field" for="managed-user-email"><span>Institutional email</span><input id="managed-user-email" name="email" type="email" autocomplete="email" required></label>
                        <label class="filter-field" for="managed-user-student-number"><span>Student number</span><input id="managed-user-student-number" name="student_number"></label>
                        <label class="filter-field" for="managed-user-course"><span>Course</span><input id="managed-user-course" name="course"></label>
                        <label class="filter-field" for="managed-user-contact"><span>Contact number</span><input id="managed-user-contact" name="contact_number" autocomplete="tel"></label>
                        <label class="filter-field" for="managed-user-emergency"><span>Emergency contact</span><input id="managed-user-emergency" name="emergency_contact"></label>
                        <label class="filter-field" for="managed-user-organization"><span>Organization</span><input id="managed-user-organization" name="organization_id"></label>
                        <label class="filter-field" for="managed-user-role"><span>Role</span>
                            <select id="managed-user-role" name="role" required>
                                <option value="student">Student</option>
                                <option value="admin">Admin</option>
                                <option value="creator">Creator</option>
                                <option value="user">User</option>
                            </select>
                        </label>
                        <label class="filter-field" for="managed-user-status"><span>Account status</span>
                            <select id="managed-user-status" name="is_active" required>
                                <option value="1">Active</option>
                                <option value="0">Inactive</option>
                            </select>
                        </label>
                    </div>

                    <fieldset class="settings-group user-preferences-fields">
                        <legend>Notification preferences</legend>
                        <label><input type="checkbox" name="pref_in_app_notifications">In-app alerts</label>
                        <label><input type="checkbox" name="pref_reservation_updates">Reservation updates</label>
                        <label><input type="checkbox" name="pref_equipment_updates">Equipment updates</label>
                        <label class="filter-field" for="managed-user-duration"><span>Default reservation duration</span>
                            <select id="managed-user-duration" name="default_duration_minutes">
                                <option value="60">1 hour</option>
                                <option value="120">2 hours</option>
                                <option value="240">4 hours</option>
                            </select>
                        </label>
                    </fieldset>

                    <fieldset class="settings-group user-password-fields">
                        <legend>Account password</legend>
                        <label class="filter-field" for="managed-user-password"><span>New password</span><input id="managed-user-password" name="password" type="password" minlength="15" maxlength="128" autocomplete="new-password" placeholder="Leave blank to keep current password"><small>Use a unique passphrase with at least 15 characters. Common or breached passwords are rejected.</small></label>
                        <label class="filter-field" for="managed-user-password-confirmation"><span>Confirm new password</span><input id="managed-user-password-confirmation" name="password_confirmation" type="password" minlength="15" maxlength="128" autocomplete="new-password"></label>
                    </fieldset>

                    <fieldset class="settings-group" data-sensitive-reauthentication hidden>
                        <legend>Confirm sensitive account change</legend>
                        <p>Changing an email, password, or role revokes the target account’s existing sessions. Confirm with your own password and a fresh authenticator or unused recovery code.</p>
                        <label class="filter-field" for="managed-admin-password"><span>Your admin password</span><input id="managed-admin-password" name="admin_password" type="password" autocomplete="current-password"></label>
                        <x-auth.verification-code-field id="managed-admin-mfa-code" name="admin_mfa_code" label="Your authenticator or recovery code" help="Enter a current code from your authenticator or an unused recovery code." :six-digits="false" input-mode="text" maxlength="32" autocapitalize="characters" />
                    </fieldset>

                    <div class="user-email-verification">
                        <label><input type="checkbox" name="email_verified" value="1"> Institutional email is verified</label>
                        <span data-user-email-verification>Not verified</span>
                    </div>
                </fieldset>

                <div class="user-edit-actions">
                    <button class="secondary-button" type="button" data-user-edit-close>Cancel</button>
                    <button class="primary-button" type="submit" data-user-edit-save disabled>Save changes</button>
                </div>
            </form>
        </dialog>
    </main>
</x-layouts.app>
