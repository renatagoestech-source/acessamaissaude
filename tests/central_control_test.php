<?php
declare(strict_types=1);

require_once __DIR__ . '/../central_control_api.php';

$cases = [
    '' => 0,
    'Saúde' => 5,
    'Acessa+ Saúde' => 13,
    str_repeat('á', 180) => 180,
];
foreach ($cases as $text => $expected) {
    if (central_text_length($text) !== $expected) {
        throw new RuntimeException('Contagem de caracteres UTF-8 incorreta.');
    }
}

$secret = 'JBSWY3DPEHPK3PXP';
$code = central_totp($secret, 1);
if (!preg_match('/^\d{6}$/', $code) || !hash_equals($code, central_totp($secret, 1))) {
    throw new RuntimeException('Geração TOTP não reproduzível.');
}

$api = file_get_contents(__DIR__ . '/../api.php');
if (!str_contains($api, "require_once __DIR__ . '/central_control_api.php';")
    || !str_contains($api, 'central_dispatch($pdo, $action);')) {
    throw new RuntimeException('A API principal não está conectada ao dispatcher da Central.');
}

$entry = file_get_contents(__DIR__ . '/../index.php');
if (!str_contains($entry, "rtrim(\$requestPath, '/') === '/central-controle'")
    || !str_contains($entry, "require __DIR__ . '/central-controle.php';")) {
    throw new RuntimeException('A rota da Central não está ligada à página de entrada.');
}

$centralApi = file_get_contents(__DIR__ . '/../central_control_api.php');
$centralUi = file_get_contents(__DIR__ . '/../central-control.js');
if (!str_contains($entry, 'href="/central-controle"')
    || !str_contains($centralApi, "'active_subscriptions'")
    || !str_contains($centralApi, "'plans_breakdown'")
    || !str_contains($centralApi, 'pl.nome AS plano_nome')
    || !str_contains($centralUi, 'Contas ativas')
    || !str_contains($centralUi, 'Suspender')
    || !str_contains($centralUi, 'Sem assinatura associada')) {
    throw new RuntimeException('Dashboard explicativo, planos associados ou gestão de cadastros ausentes.');
}

echo "Central control tests: OK\n";
