<?php

namespace App\Http\Controllers;

use App\Http\Requests\ImportStudentRosterRequest;
use App\Models\StudentRosterEntry;
use App\Services\StudentRosterImportService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StudentRosterController extends Controller
{
    public function index(Request $request): View
    {
        $this->authorizeStaff($request);

        return view('admin.student-roster', [
            'totalStudents' => StudentRosterEntry::query()->count(),
            'activeStudents' => StudentRosterEntry::query()->active()->count(),
        ]);
    }

    public function import(ImportStudentRosterRequest $request, StudentRosterImportService $importer): RedirectResponse
    {
        $count = $importer->import($request->file('roster_file'));

        return redirect()->route('student-roster.index')->with('status', "{$count} student roster rows imported.");
    }

    public function template(Request $request): StreamedResponse
    {
        $this->authorizeStaff($request);

        return response()->streamDownload(static function (): void {
            $output = fopen('php://output', 'wb');
            fputcsv($output, ['student_number', 'name', 'campus_email', 'course', 'organization', 'status']);
            fclose($output);
        }, 'student-roster-template.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function authorizeStaff(Request $request): void
    {
        abort_unless(in_array($request->user()?->role, ['admin', 'creator'], true), 403);
    }
}
