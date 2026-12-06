/**
 * weeklyPrograms.js
 * Satu-satunya sumber kebenaran untuk 4 program mingguan.
 * Di-import oleh home.js, schedule.js, dan timer.js.
 */

export const WEEKLY_PROGRAMS = [
  {
    id: 'prog_1',
    title: 'Core & Kekuatan',
    sub: 'Otot Perut • Menengah • 6 gerakan',
    durasi: '25 menit',
    icon: 'body-outline',
    color: '#ECFDF5',
    exercises: [
      { nama: 'Plank',            reps: 30, durasi: 30 },
      { nama: 'Sit Up',           reps: 15, durasi: 0  },
      { nama: 'Russian Twist',    reps: 20, durasi: 0  },
      { nama: 'Mountain Climber', reps: 20, durasi: 0  },
      { nama: 'Glute Bridge',     reps: 15, durasi: 0  },
      { nama: 'Side Plank',       reps: 20, durasi: 20 },
    ],
  },
  {
    id: 'prog_2',
    title: 'Kardio Pagi',
    sub: 'Seluruh Tubuh • Rendah • 5 gerakan',
    durasi: '20 menit',
    icon: 'walk-outline',
    color: '#EFF6FF',
    exercises: [
      { nama: 'Jumping Jack',     reps: 30, durasi: 0 },
      { nama: 'High Knees',       reps: 20, durasi: 0 },
      { nama: 'Burpee',           reps: 10, durasi: 0 },
      { nama: 'Mountain Climber', reps: 20, durasi: 0 },
      { nama: 'Squat',            reps: 15, durasi: 0 },
    ],
  },
  {
    id: 'prog_3',
    title: 'Full Body Kekuatan',
    sub: 'Seluruh Tubuh • Menengah • 5 gerakan',
    durasi: '30 menit',
    icon: 'barbell-outline',
    color: '#FEF3C7',
    exercises: [
      { nama: 'Push Up',      reps: 12, durasi: 0  },
      { nama: 'Squat',        reps: 15, durasi: 0  },
      { nama: 'Lunges',       reps: 12, durasi: 0  },
      { nama: 'Glute Bridge', reps: 15, durasi: 0  },
      { nama: 'Plank',        reps: 30, durasi: 30 },
    ],
  },
  {
    id: 'prog_4',
    title: 'Upper Body',
    sub: 'Lengan & Dada • Menengah • 5 gerakan',
    durasi: '25 menit',
    icon: 'fitness-outline',
    color: '#F5F3FF',
    exercises: [
      { nama: 'Push Up',       reps: 12, durasi: 0  },
      { nama: 'Pull Up',       reps: 8,  durasi: 0  },
      { nama: 'Sit Up',        reps: 15, durasi: 0  },
      { nama: 'Russian Twist', reps: 20, durasi: 0  },
      { nama: 'Plank',         reps: 30, durasi: 30 },
    ],
  },
];

// Program berdasarkan index hari (0=Min..6=Sab) — rotasi dari 4 program
export function programForDay(dowIndex) {
  return WEEKLY_PROGRAMS[dowIndex % WEEKLY_PROGRAMS.length];
}

// Program hari ini
export function todayProgram() {
  return programForDay(new Date().getDay());
}
