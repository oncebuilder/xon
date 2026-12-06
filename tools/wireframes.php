<?php
/* wireframes.php - the optional level 1 tool, and the renderer of level 2 (Xonry). One file, no install.
 *   php wireframes.php [site-folder]     writes the finished site into publish/ inside that folder
 * Reads: index.html, wireframes.json, layers/. Writes: only publish/. Running it twice writes the same bytes. */

/** "/about.html", "/about/", "about" -> "/about"; "/index.html" -> "/" */
function wf_key(string $path): string {
	$path = preg_replace(['~/index\.html$~', '~\.html$~', '~/+$~'], ['/', '', ''], $path);
	return $path === '' ? '/' : ($path[0] === '/' ? $path : '/' . $path);
}
/** "/layers/hero.html", "layers/hero.html", "hero.html" -> "hero.html" */
function wf_name($name): string { return is_string($name) ? preg_replace('~^/?layers/~', '', $name) : ''; }
function wf_kind(string $name): string { return preg_match('~^(?:[A-Za-z0-9][\w-]*/)*[A-Za-z0-9][\w.-]*\.(html|php|css|js)$~', $name, $m) ? $m[1] : ''; }
function wf_h(string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }
/** the text of the first <h1>, tags off; only &amp; &lt; &gt; &quot; and &#NN; are decoded (the browser part does the same) */
function wf_h1(string $html): string {
	if (!preg_match('~<h1[^>]*>(.*?)</h1>~is', $html, $m)) return '';
	$t = preg_replace('~<[^>]*>~', '', $m[1]);
	$t = preg_replace_callback('~&(#\d+|amp|lt|gt|quot);~', fn($e) => mb_chr($e[1][0] === '#' ? (int)substr($e[1], 1) : ['amp' => 38, 'lt' => 60, 'gt' => 62, 'quot' => 34][$e[1]], 'UTF-8'), $t);
	return trim(preg_replace('~\s+~u', ' ', $t));
}
/** the folder of a site in a sub-folder: <meta name="xon-base" content="/mysite/"> in index.html -> "/mysite/"; otherwise "/" */
function wf_base(string $index): string {
	if (!preg_match('~<meta\b[^>]*\bname=["\']xon-base["\'][^>]*>~i', $index, $m) || !preg_match('~\bcontent=["\']([^"\']*)["\']~i', $m[0], $c)) return '/';
	$b = trim($c[1], '/');
	return $b === '' ? '/' : "/$b/";
}
function wf_stamp(string $file): string { return gmdate('YmdHi', filemtime($file)); }

/** Reads the folder. -> ['folder','index','layout','pages'=>[addr=>[title,description,layers,layout]],'errors','warnings','php'] */
function wireframes_read(string $folder, bool $check = true): array {
	$folder = rtrim($folder, '/');
	$s = ['folder' => $folder, 'index' => '', 'layout' => [], 'pages' => [], 'errors' => [], 'warnings' => [], 'php' => [], 'base' => '/'];
	$e = function (string $m) use (&$s) { $s['errors'][] = $m; };
	$w = function (string $m) use (&$s) { $s['warnings'][] = $m; };
	foreach (['index.html', 'wireframes.json'] as $f) if (!is_file("$folder/$f")) $e("$f: not found in $folder");
	if (!is_dir("$folder/layers")) $e('layers/: not found (the folder of the layer files)');
	if ($s['errors']) return $s;
	$s['index'] = file_get_contents("$folder/index.html");
	$s['base'] = wf_base($s['index']);
	foreach (['</head>', '</body>', '<title>'] as $t) if (stripos($s['index'], $t) === false) $e("index.html: no $t");
	$json = json_decode(file_get_contents("$folder/wireframes.json"), true);
	if (!is_array($json)) { $e('wireframes.json: ' . (json_last_error() ? 'not valid JSON (' . json_last_error_msg() . ')' : 'not an object')); return $s; }
	foreach ($json as $k => $_) if ($k !== 'layout' && $k !== 'pages' && $k !== 'preload') $w("wireframes.json: unknown key \"$k\" is ignored");
	if (empty($json['pages']) || !is_array($json['pages'])) { $e('wireframes.json: "pages" is missing or empty'); return $s; }
	$list = function ($a, string $where, ?array &$gaps = null) use (&$s, $e, $w, $folder): array {
		$out = [];
		if ($a !== null && !is_array($a)) { $e("wireframes.json: ($where) must be a list in [ ], not one string or number"); $gaps[] = "wireframes.json: ($where) must be a list in [ ]"; }
		foreach (is_array($a) ? $a : [] as $raw) {
			$n = wf_name($raw);
			if ($n === '@page') { $out[] = $n; continue; }
			if (!wf_kind($n)) { $e("wireframes.json: \"" . (is_string($raw) ? $raw : json_encode($raw)) . "\" ($where): a layer name has only letters, digits, - _ and ., ends in .html .php .css or .js, and does not leave layers/"); $gaps[] = "wireframes.json lists \"" . (is_string($raw) ? $raw : json_encode($raw)) . "\", which is not a usable name: use letters, digits, - _ and . only (about-us.html, not About Us.html), in the file and in wireframes.json"; continue; }
			if (!is_file("$folder/layers/$n")) { $e("layers/$n: listed in $where but the file does not exist"); $gaps[] = "layers/$n is missing"; continue; }
			if (wf_kind($n) === 'php') $s['php'][$n] = true;
			$out[] = $n;
		}
		if (count(array_keys($out, '@page')) > 1) $e("wireframes.json: two @page in one layout ($where)");
		return $out;
	};
	$s['layoutGaps'] = [];
	$s['layout'] = $list($json['layout'] ?? [], 'layout', $s['layoutGaps']);
	if ($s['layout'] && !in_array('@page', $s['layout'], true)) $w('wireframes.json: the layout has no "@page", so no page is shown in it');
	$seen = [];
	foreach ($json['pages'] as $address => $p) {
		$k = wf_key((string)$address);
		if (isset($seen[$k])) { $e("wireframes.json: the page $k is written twice (\"$seen[$k]\" and \"$address\")"); continue; }
		$seen[$k] = $address;
		if (is_array($p) && array_is_list($p)) $p = ['layers' => $p];
		if (!is_array($p)) { $e("wireframes.json: the page \"$address\" is neither a list nor an object"); continue; }
		foreach ($p as $f => $_) if (!in_array($f, ['title', 'description', 'layers', 'layout'], true)) $w("wireframes.json: unknown key \"$f\" in page \"$address\" is ignored");
		$gaps = [];
		$mine = $list($p['layers'] ?? [], $address, $gaps);
		if (isset($p['layout'])) $lay = $list($p['layout'], "$address layout", $gaps); else { $lay = $s['layout']; $gaps = array_merge($s['layoutGaps'], $gaps); }
		$s['pages'][$k] = ['title' => $p['title'] ?? null, 'description' => $p['description'] ?? null, 'layers' => $mine, 'layout' => $lay, 'gaps' => $gaps];
	}
	if (!$check) return $s; // Xonry at request time: the names are read, the text of every layer is not
	$all = [];
	foreach ($s['pages'] as $k => $p) foreach (array_merge($p['layers'], $p['layout'], $s['layout']) as $n) if ($n !== '@page') $all[$n] = true;
	foreach (array_keys($all) as $n) {
		if (!is_file("$folder/layers/$n") || wf_kind($n) !== 'html') continue;
		$t = file_get_contents("$folder/layers/$n");
		if (preg_match('~<script[\s>]|\son[a-z]+\s*=\s*["\']~i', $t)) $e("layers/$n: a <script> or on...= in a layer is taken out by XON; list a .js file and write data-on-click");
		if (preg_match('~<(html|head|body|main)[\s>]~i', $t, $m)) $e("layers/$n: a layer is a piece of a page: no <{$m[1]}> in it");
		if (preg_match('~\bid=["\']page["\']~', $t)) $w("layers/$n: id=\"page\" is the page area; use another id");
		if (preg_match_all('~<img\b[^>]*>~i', $t, $im)) foreach ($im[0] as $tag) if (!preg_match('~\bwidth=~i', $tag) || !preg_match('~\bheight=~i', $tag)) { $w("layers/$n: an <img> without width and height lets the page jump when it loads"); break; }
		if (preg_match_all('~\b(?:src|href)=["\']([^"\']*)["\']~i', $t, $im)) foreach ($im[1] as $a) {
			if ($a === '' || preg_match('~^(/|#|https?:|mailto:|tel:|data:)~i', $a)) {
				if ($a !== '' && $a[0] === '/' && !preg_match('~^//~', $a) && $s['base'] !== '/' && strpos($a, $s['base']) !== 0 && $a !== rtrim($s['base'], '/')) { $w("layers/$n: the address $a does not start with {$s['base']} (the folder of this site): write {$s['base']}" . ltrim($a, '/')); continue; }
				if ($a !== '' && $a[0] === '/' && !preg_match('~^//~', $a)) { $path = preg_replace('~[?#].*$~', '', $a); if ($s['base'] !== '/') $path = '/' . substr($path, strlen($s['base'])); if (!isset($s['pages'][wf_key($path)]) && !is_file($folder . $path) && !is_file($folder . rtrim($path, '/') . '/index.html')) $w("layers/$n: the link $a leads to no page and no file"); }
				continue;
			}
			$w("layers/$n: the address \"$a\" does not start with / (a layer is shown at pages of different depth)");
		}
	}
	foreach ($s['pages'] as $k => $p) {
		if (is_dir($folder . $k) && $k !== '/') $w("page $k is also a folder: the file {$k}.html and the folder $k/ are both there");
		if ($p['title'] === null) { $has = false; foreach ($p['layers'] as $n) if (wf_kind($n) === 'html' && wf_h1((string)@file_get_contents("$folder/layers/$n"))) $has = true; if (!$has && $k !== '/404') $w("page $k has no title and no <h1> in its own layers");	}
	}
	if (preg_match_all('~\b(?:src|href)=["\']([^"\']*)["\']~i', $s['index'], $im)) foreach ($im[1] as $a) if ($a !== '' && !preg_match('~^(/|#|https?:|mailto:|tel:|data:)~i', $a)) $w("index.html: the address \"$a\" does not start with /");
	if ($s['base'] !== '/' && preg_match_all('~<(?:link|script)\b[^>]*\b(?:src|href)=["\']([^"\']*)["\']~i', $s['index'], $im)) foreach ($im[1] as $a) if ($a !== '' && $a[0] === '/' && !preg_match('~^//~', $a) && strpos($a, $s['base']) !== 0) $w("index.html: the address $a does not start with {$s['base']} (the folder of this site): write {$s['base']}" . ltrim($a, '/'));
	return $s;
}

/** the complete page of one address -> ['status' => 200|404, 'html' => ...]. $runPhp(path) -> HTML of one .php layer. */
function wireframes_page(array $site, string $address, ?callable $runPhp = null): array {
	$k = wf_key(parse_url($address, PHP_URL_PATH) ?: '/');
	$status = 200;
	if ($k === '/404' || !isset($site['pages'][$k])) { $status = 404; $k = '/404'; }
	if (!isset($site['pages'][$k])) {
		$h = preg_replace('~<title>.*?</title>~is', '<title>Page not found</title>', $site['index'], 1);
		$h = preg_replace('~<noscript>.*?</noscript>~is', '', $h);
		return ['status' => 404, 'html' => str_ireplace('</body>', "<main id=\"page\" data-wireframe=\"/404\" tabindex=\"-1\"><p>Page not found.</p></main>\n</body>", $h)];
	}
	$p = $site['pages'][$k]; $dir = $site['folder'] . '/layers/';
	$read = function (string $n) use ($dir, $runPhp, $site) {
		if (wf_kind($n) === 'php') { if (!$runPhp) throw new RuntimeException("layers/$n needs Xonry (it is PHP)"); $t = (string)$runPhp($dir . $n); }
		else $t = file_get_contents($dir . $n);
		return "<!-- layers/$n -->\n" . $t . (substr($t, -1) === "\n" ? '' : "\n");
	};
	$at = array_search('@page', $p['layout'], true); if ($at === false) $at = count($p['layout']);
	$before = array_slice($p['layout'], 0, $at); $after = array_slice($p['layout'], $at + 1);
	$text = function (array $names) use ($read): string { $o = ''; foreach ($names as $n) if (in_array(wf_kind($n), ['html', 'php'], true)) $o .= $read($n); return $o; };
	$own = $text($p['layers']);
	if (!empty($p['gaps'])) { $status = 500; $own = '<p role="alert">This page could not be shown: ' . wf_h(implode('; ', array_unique($p['gaps']))) . ".</p>\n"; }
	$title = $p['title'] ?? wf_h1(preg_replace('~^<!-- .*? -->$~m', '', $own));
	if ($title === '') $title = preg_match('~<title>(.*?)</title>~is', $site['index'], $m) ? html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5) : '';
	$stamped = fn(string $n) => $site['base'] . 'layers/' . $n . '?v=' . wf_stamp($dir . $n);
	$h = preg_replace_callback('~<title>.*?</title>~is', fn() => '<title>' . wf_h($title) . '</title>', $site['index'], 1);
	$head = '';
	if ($p['description'] !== null) { $h = preg_replace('~[ \t]*<meta\s+name=["\']description["\'][^>]*>\R?~i', '', $h); $head .= '<meta name="description" content="' . wf_h($p['description']) . "\">\n"; }
	$head .= '<meta property="og:title" content="' . wf_h($title) . "\">\n";
	if ($p['description'] !== null) $head .= '<meta property="og:description" content="' . wf_h($p['description']) . "\">\n";
	$files = array_merge($p['layout'], $p['layers']);
	foreach ($files as $n) if (wf_kind($n) === 'css') $head .= '<link rel="stylesheet" href="' . wf_h($stamped($n)) . "\">\n";
	$h = preg_replace_callback('~[ \t]*</head>~i', fn() => $head . '</head>', $h, 1);
	$h = preg_replace('~<noscript>.*?</noscript>~is', '', $h);
	$tail = $text($before) . '<main id="page" data-wireframe="' . wf_h($k) . "\" tabindex=\"-1\">\n" . $own . "</main>\n" . $text($after);
	foreach ($files as $n) if (wf_kind($n) === 'js') $tail .= '<script src="' . wf_h($stamped($n)) . "\" defer></script>\n";
	$h = preg_replace_callback('~[ \t]*</body>~i', fn() => $tail . '</body>', $h, 1);
	return ['status' => $status, 'html' => $h];
}

/** the file a page is written to: / -> index.html, /about -> about.html, /docs/install -> docs/install.html */
function wf_file(string $k): string { return $k === '/' ? 'index.html' : substr($k, 1) . '.html'; }

function wf_rmtree(string $d): void {
	foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($d, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f) $f->isDir() && !$f->isLink() ? rmdir($f->getPathname()) : unlink($f->getPathname());
}

function wf_main(array $argv): int {
	$folder = realpath($argv[1] ?? getcwd());
	if (!$folder || !is_dir($folder)) { fwrite(STDERR, "wireframes.php: no such folder\n"); return 1; }
	$site = wireframes_read($folder);
	$err = $site['errors'];
	foreach (array_keys($site['php']) as $n) $err[] = "layers/$n: a .php layer needs Xonry; never upload it to a host without PHP";
	$pub = "$folder/publish"; $note = 'MADE-BY-WIREFRAMES.txt';
	if (!$err && is_dir($pub) && !is_file("$pub/$note") && count(scandir($pub)) > 2) $err[] = 'publish/ was not made by this command; move it away';
	$out = [];
	if (!$err) foreach ($site['pages'] as $k => $_) { try { $out[wf_file($k)] = wireframes_page($site, $k)['html']; } catch (Throwable $t) { $err[] = $t->getMessage(); } }
	foreach ($site['warnings'] as $m) fwrite(STDERR, "warning: $m\n");
	if ($err) { foreach ($err as $m) fwrite(STDERR, "$m\n"); return 1; }
	if (is_dir($pub)) wf_rmtree($pub); else mkdir($pub);
	file_put_contents("$pub/$note", "This folder was written by wireframes.php from the folder above it. Change the files there, not here, and run the command again. You may delete this folder at any time.\n");
	$n = 0;
	foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($folder, FilesystemIterator::SKIP_DOTS)) as $f) {
		$rel = substr($f->getPathname(), strlen($folder) + 1);
		if ($rel === 'wireframes.php' || strpos($rel, 'publish/') === 0 || $rel[0] === '.' || strpos($rel, '/.') !== false) continue;
		@mkdir(dirname("$pub/$rel"), 0777, true); copy($f->getPathname(), "$pub/$rel"); $n++;
	}
	foreach ($out as $file => $html) { @mkdir(dirname("$pub/$file"), 0777, true); file_put_contents("$pub/$file", $html); }
	fwrite(STDOUT, "publish/: " . count($out) . " pages written, $n files copied\n");
	return 0;
}
if (PHP_SAPI === 'cli' && isset($argv[0]) && realpath($argv[0]) === __FILE__) exit(wf_main($argv));
