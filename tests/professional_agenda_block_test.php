<?php
declare(strict_types=1);

require_once __DIR__ . '/../common.php';

function expect_block_times(?array $expected, ?array $actual, string $label): void
{
    if ($actual !== $expected) {
        throw new RuntimeException($label . ': resultado inesperado.');
    }
}

expect_block_times(
    ['start' => '00:00', 'end' => '23:59'],
    normalize_agenda_block_times('00:00', '00:00'),
    '00:00–00:00 deve representar bloqueio de dia inteiro'
);
expect_block_times(
    ['start' => '09:00', 'end' => '10:30'],
    normalize_agenda_block_times('09:00', '10:30'),
    'Intervalo parcial válido deve ser mantido'
);
expect_block_times(null, normalize_agenda_block_times('09:00', '09:00'), 'Horários iguais fora do modo dia inteiro');
expect_block_times(null, normalize_agenda_block_times('10:00', '09:00'), 'Horário final anterior ao inicial');
expect_block_times(null, normalize_agenda_block_times('24:00', '24:30'), 'Horário fora do formato permitido');

if (!valid_date('2026-12-24') || !valid_date('2027-01-03')) {
    throw new RuntimeException('Datas ISO válidas da reprodução foram rejeitadas.');
}

$api = file_get_contents(__DIR__ . '/../api.php');
if (!str_contains($api, 'normalize_agenda_block_times(')) {
    throw new RuntimeException('O handler da API deve usar a normalização de intervalos testada.');
}

$script = file_get_contents(__DIR__ . '/../script.js');
if (!str_contains($script, 'function normalizarBloqueioAgenda(')
    || !str_contains($script, '.map(normalizarBloqueioAgenda)')
    || !str_contains($script, 'b.datainicio')
    || !str_contains($script, 'b.horainicio')) {
    throw new RuntimeException('A interface deve normalizar aliases PostgreSQL dos campos de bloqueio.');
}

echo "Professional agenda block tests: OK\n";
