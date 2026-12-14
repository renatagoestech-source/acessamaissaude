<?php
declare(strict_types=1);

header('Cache-Control: no-store, private, max-age=0');
header('Pragma: no-cache');
header('X-Robots-Tag: noindex, nofollow, noarchive');
$cssVersion = substr(hash_file('sha256', __DIR__ . '/central-control.css') ?: '1', 0, 16);
$jsVersion = substr(hash_file('sha256', __DIR__ . '/central-control.js') ?: '1', 0, 16);
?>
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="noindex,nofollow,noarchive">
  <title>Central de Controle | Acessa+ Saúde</title>
  <link rel="stylesheet" href="/central-control.css?v=<?= htmlspecialchars($cssVersion, ENT_QUOTES, 'UTF-8') ?>">
</head>
<body>
  <main id="centralControlMount" aria-live="polite"></main>
  <script src="/central-control.js?v=<?= htmlspecialchars($jsVersion, ENT_QUOTES, 'UTF-8') ?>" defer></script>
</body>
</html>
