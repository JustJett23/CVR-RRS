<?php

namespace App\Models;

use Database\Factories\RoomFactory;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Room extends Model
{
    private const NON_RESERVABLE_KEYWORDS = [
        'toilet',
        'restroom',
        'washroom',
        'comfort room',
        'office',
        'canteen',
        'garden',
        'hallway',
        'corridor',
        'open space',
        'open-space',
        'open_space',
        'lobby',
        'stair',
        'service',
        'electrical',
        'utility',
        'janitor',
        'storage',
    ];

    /** @use HasFactory<RoomFactory> */
    use HasFactory, SoftDeletes;

    protected $fillable = ['floor_id', 'code', 'name', 'type', 'capacity', 'status', 'description', 'metadata'];

    protected function casts(): array
    {
        return ['capacity' => 'integer', 'metadata' => 'array'];
    }

    #[Scope]
    protected function reservable(Builder $query): void
    {
        foreach (self::NON_RESERVABLE_KEYWORDS as $keyword) {
            $pattern = '%'.$keyword.'%';

            $query
                ->whereRaw("LOWER(COALESCE(code, '')) NOT LIKE ?", [$pattern])
                ->whereRaw("LOWER(COALESCE(name, '')) NOT LIKE ?", [$pattern])
                ->whereRaw("LOWER(COALESCE(type, '')) NOT LIKE ?", [$pattern]);
        }
    }

    public function isReservable(): bool
    {
        $roomDetails = mb_strtolower(implode(' ', array_filter([$this->code, $this->name, $this->type])));

        foreach (self::NON_RESERVABLE_KEYWORDS as $keyword) {
            if (str_contains($roomDetails, $keyword)) {
                return false;
            }
        }

        return true;
    }

    public function floor(): BelongsTo
    {
        return $this->belongsTo(Floor::class);
    }

    public function reservations(): HasMany
    {
        return $this->hasMany(Reservation::class);
    }

    public function maintenancePeriods(): HasMany
    {
        return $this->hasMany(MaintenancePeriod::class);
    }
}
