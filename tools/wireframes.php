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
function wf_kind(string $name): string { return preg_match('~^(?:[A-Za-z0-9][\w-]*/)*[A-Za-z0-9][\w.-]*\.(html|php|css|js)$~D', $name, $m) ? $m[1] : ''; }
function wf_h(string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }
/** the text of the first <h1>, tags off; only &amp; &lt; &gt; &quot; and &#NN; are decoded (the browser part does the same) */
function wf_h1(string $html): string {
	if (!preg_match('~<h1[^>]*>(.*?)</h1>~is', $html, $m)) return '';
	$t = preg_replace('~<[^>]*>~', '', $m[1]);
	$t = preg_replace_callback('~&(#\d+|amp|lt|gt|quot);~', fn($e) => mb_chr($e[1][0] === '#' ? (int)substr($e[1], 1) : ['amp' => 38, 'lt' => 60, 'gt' => 62, 'quot' => 34][$e[1]], 'UTF-8'), $t);
	return trim(preg_replace('~\s+~u', ' ', preg_replace('~[\x{0}-\x{8}\x{b}\x{c}\x{e}-\x{1f}\x{7f}-\x{9f}\x{fffe}\x{ffff}]~u', '', $t)));
}
/** the folder of a site in a sub-folder: <meta name="xon-base" content="/mysite/"> in index.html -> "/mysite/"; otherwise "/" */
function wf_base(string $index): string {
	if (!preg_match('~<meta\b[^>]*\bname=["\']xon-base["\'][^>]*>~i', $index, $m) || !preg_match('~\bcontent=["\']([^"\']*)["\']~i', $m[0], $c)) return '/';
	$b = trim($c[1], '/');
	return $b === '' ? '/' : "/$b/";
}
/** the file of a site address ("/layers/a.js", base "/mysite/" -> folder/layers/a.js) when it is a file INSIDE the folder (symbolic links resolved), else null */
function wf_file_of(string $folder, string $base, string $addr): ?string {
	$p = realpath(rtrim($folder, '/') . '/' . substr($addr, strlen($base))); $r = realpath($folder);
	return $p !== false && $r !== false && is_file($p) && strpos($p, $r . '/') === 0 ? $p : null;
}
/** the <script> and <link> tags of a layer as a browser reads them on an ordinary page: not in a comment, an attribute value, a textarea, title, style, xmp, iframe,
 *  noscript or template (text, or inert); in svg and math those are no text containers (an svg <title> script runs, as on any page) except inside an HTML integration
 *  point (foreignObject, desc, title; mi, mo, mn, ms, mtext) or after a tag that leaves svg/math (<p>, <div> ...); a math <script> never runs (marked [4])
 *  -> [[[offset, length, attributes, code (null for a link), math], ...], an on...= attribute seen] */
function wf_tags(string $t): array {
	$o = []; $n = strlen($t); $i = 0; $tpl = 0; $ns = []; $on = false; $ws = " \t\n\r\f"; $out = ['b', 'big', 'blockquote', 'body', 'br', 'center', 'code', 'dd', 'div', 'dl', 'dt', 'em', 'embed', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'hr', 'i', 'img', 'li', 'listing', 'menu', 'meta', 'nobr', 'ol', 'p', 'pre', 'ruby', 's', 'small', 'span', 'strong', 'strike', 'sub', 'sup', 'table', 'tt', 'u', 'ul', 'var']; // $ns: the open svg/math elements and integration points, [name, 'svg'|'math'|'html']; $out: the tags that leave svg/math
	while (($i = strpos($t, '<', $i)) !== false) {
		if (substr($t, $i, 4) === '<!--') { $e = strpos($t, '-->', $i + 2); if ($e === false) break; $i = $e + 3; continue; }
		if (!preg_match('~\G<(/?)([a-zA-Z][^\s/>]*)~', $t, $m, 0, $i)) { if (strpos('!?/', $t[$i + 1] ?? 'x') !== false) { $e = strpos($t, '>', $i); if ($e === false) break; $i = $e + 1; } else $i++; continue; }
		$name = strtolower($m[2]); $s = $i; $i += strlen($m[0]); $at = [];
		for (;;) { // the attributes: a name, then = and a value in " ", ' ' or none
			$i += strspn($t, $ws . '/', $i); if ($i >= $n || $t[$i] === '>') break;
			$l = 1 + strcspn($t, $ws . '/>=', $i + 1); $an = strtolower(substr($t, $i, $l)); $i += $l; $j = $i + strspn($t, $ws, $i); $v = '';
			if (($t[$j] ?? '') === '=') {
				$j += 1 + strspn($t, $ws, $j + 1); $q = $t[$j] ?? '';
				if ($q === '"' || $q === "'") { $e = strpos($t, $q, $j + 1); if ($e === false) { $i = $n; break; } $v = substr($t, $j + 1, $e - $j - 1); $i = $e + 1; }
				else { $l = strcspn($t, $ws . '>', $j); $v = substr($t, $j, $l); $i = $j + $l; }
			}
			if (!isset($at[$an])) $at[$an] = html_entity_decode($v, ENT_QUOTES | ENT_HTML5, 'UTF-8');
			if (strncmp($an, 'on', 2) === 0 && $m[1] === '') $on = true;
		}
		if ($i++ >= $n) break; $top = $ns ? end($ns)[1] : 'html'; $self = substr($t, $i - 2, 1) === '/';
		if ($top !== 'html' && ($m[1] === '' ? in_array($name, $out, true) || ($name === 'font' && array_intersect_key($at, ['color' => 1, 'face' => 1, 'size' => 1])) : $name === 'p' || $name === 'br')) { // leaves svg/math
			while ($ns && end($ns)[1] !== 'html') array_pop($ns); $top = $ns ? end($ns)[1] : 'html'; }
		if ($m[1] === '/') { for ($j = count($ns) - 1; $j >= 0; $j--) if ($ns[$j][0] === $name) { array_splice($ns, $j); continue 2; } if ($name === 'template' && $tpl && $top === 'html') $tpl--; continue; }
		if ($name === 'svg' || $name === 'math') { if (!$self) $ns[] = [$name, $name]; continue; }
		if ($top !== 'html') { // inside svg or math
			if (!$self && (in_array($name, $top === 'svg' ? ['foreignobject', 'desc', 'title'] : ['mi', 'mo', 'mn', 'ms', 'mtext'], true) || ($name === 'annotation-xml' && preg_match('~^(text/html|application/xhtml\+xml)$~iD', $at['encoding'] ?? '')))) { $ns[] = [$name, 'html']; continue; } // an HTML integration point
			if ($name !== 'script' || $self) continue; } // an svg <script> runs, a math one does not (its text is still skipped to </script>, and it is marked)
		if ($name === 'template') { $tpl++; continue; } if ($name === 'plaintext') break;
		if ($name === 'script' || in_array($name, ['style', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'textarea', 'title'], true)) { // its text runs to its end tag
			$c = $i; $e = preg_match('~</' . $name . '[\s/>]~i', $t, $z, PREG_OFFSET_CAPTURE, $i) ? $z[0][1] : $n; $g = $e < $n ? strpos($t, '>', $e) : false; $i = $g === false ? $n : $g + 1;
			if ($name === 'script' && !$tpl) $o[] = [$s, $i - $s, $at, substr($t, $c, $e - $c), $top === 'math']; // [4]: a math script, which never runs (level 0 takes it out: XON947)
		} elseif ($name === 'link' && !$tpl && $top === 'html') $o[] = [$s, $i - $s, $at, null];
	}
	return [$o, $on];
}
/** a script that runs: no src; type empty, JavaScript or module */
function wf_runs(array $x): bool { return $x[3] !== null && empty($x[4]) && !isset($x[2]['src']) && preg_match('~^(|module|(text|application)/javascript)$~D', strtolower($x[2]['type'] ?? '')); }
/** a named file: <script src> (type empty or JavaScript) or <link rel="stylesheet" href> */
function wf_names(array $x): bool { $a = $x[2]; return $x[3] !== null ? empty($x[4]) && isset($a['src']) && preg_match('~^(|(text|application)/javascript)$~iD', $a['type'] ?? '') : isset($a['href']) && preg_match('~^stylesheet$~iD', $a['rel'] ?? ''); }
function wf_cut(string $t, array $tags): string { foreach (array_reverse($tags) as $x) $t = substr($t, 0, $x[0]) . substr($t, $x[0] + $x[1]); return $t; }
/** the files a layer names with <script src="/layers/a.js" defer></script> and <link rel="stylesheet" href="/layers/a.css"> (same rules as the browser part):
 *  -> [text without those tags, [[isScript, address, media], ...], [refused address, ...]] */
function wf_named(string $t, string $base): array {
	$files = []; $refused = []; $cut = array_values(array_filter(wf_tags($t)[0], 'wf_names'));
	foreach ($cut as $x) {
		$js = $x[3] !== null; $addr = $x[2][$js ? 'src' : 'href'];
		if (strpos($addr, $base) !== 0 || !preg_match('~^/(?:[\w.-]+/)*[\w.-]+\.(js|css)$~D', $addr, $e) || strpos($addr, '..') !== false || ($e[1] === 'css') === $js) $refused[] = $addr;
		else $files[] = [$js, $addr, $x[2]['media'] ?? ''];
	}
	return [wf_cut($t, $cut), $files, $refused];
}
/** the scripts written in a layer that RUN, in the order they stand: [[code, isModule], ...] */
function wf_inline(string $t): array { return array_map(fn($x) => [$x[3], strtolower($x[2]['type'] ?? '') === 'module'], array_values(array_filter(wf_tags($t)[0], 'wf_runs'))); }
/** a layer text without its scripts that run -> [text, [[code, isModule], ...]] */
function wf_split_inline(string $t): array { return [wf_cut($t, array_values(array_filter(wf_tags($t)[0], 'wf_runs'))), wf_inline($t)]; }
/** what level 0 takes out of a layer (XON947): an on...= attribute, or a script that neither runs nor names a file */
function wf_947(string $t): bool { [$tags, $on] = wf_tags($t); foreach ($tags as $x) if ($x[3] !== null && !wf_runs($x) && !wf_names($x)) return true; return $on; }
/** the page's own Content-Security-Policy meta tags with a script-src: the sha256 of each script written in a layer is added there (only in the page written; never when the policy allows 'unsafe-inline', which a hash would switch off) */
function wf_csp_hashes(string $h, array $codes): string {
	if (!$codes) return $h;
	$hash = []; // the browser hashes a script it parsed with CRLF and CR turned into LF, a script made by the part from the fetched text as it is: both forms
	foreach ($codes as [$c]) foreach (array_unique([$c, preg_replace('~\r\n?~', "\n", $c)]) as $f) $hash["'sha256-" . base64_encode(hash('sha256', $f, true)) . "'"] = 1;
	return preg_replace_callback('~<meta\b[^>]*\bhttp-equiv\s*=\s*["\']?content-security-policy["\']?[^>]*>~i', function ($t) use ($hash) {
		return preg_replace_callback('~(\bcontent\s*=\s*)(?:"([^"]*)"|\'([^\']*)\')~i', function ($c) use ($hash) {
			$q = isset($c[3]) ? "'" : '"'; $v = html_entity_decode($c[2] !== '' ? $c[2] : ($c[3] ?? ''), ENT_QUOTES | ENT_HTML5);
			$d = array_map('trim', explode(';', $v)); $own = false; $def = null; // script-src and script-src-elem fall back to default-src: a policy with only that gets a script-src of its sources
			foreach ($d as $i => $dir) { if (preg_match('~^script-src(-elem)?(\s|$)~i', $dir)) $own = true; elseif (preg_match('~^default-src\s+(.*)$~is', $dir, $z)) $def = $z[1]; }
			if (!$own && $def !== null && stripos($def, "'unsafe-inline'") === false) $d[] = trim('script-src ' . trim(preg_replace(["~\\s*'none'\\s*~i", '~\\s+~'], ' ', $def)));
			foreach ($d as $i => $dir) {
				if (!preg_match('~^(script-src|script-src-elem)(\s|$)~i', $dir) || stripos($dir, "'unsafe-inline'") !== false) continue;
				foreach (array_keys($hash) as $x) if (strpos($dir, $x) === false) $d[$i] .= ' ' . $x;
			}
			$n = implode('; ', array_filter($d, fn($z) => $z !== '')); if ($n === $v) return $c[0]; $v = $n;
			return $c[1] . ($q === "'" ? "'" . htmlspecialchars($v, ENT_QUOTES | ENT_HTML5) . "'" : '"' . htmlspecialchars($v, ENT_COMPAT | ENT_HTML5) . '"');
		}, $t[0], 1);
	}, $h);
}
/** a control character (not tab, line feed, carriage return) or a character XML 1.0 cannot hold: such text is refused in a url and in page metadata */
function wf_ctl(string $s): bool { return (bool)preg_match('~[\x{0}-\x{8}\x{b}\x{c}\x{e}-\x{1f}\x{7f}-\x{9f}\x{fffe}\x{ffff}]~u', $s); }
/** a script written in a layer runs at the end of the body, before a deferred script of the head: so the XON file in the head (xon.site.min.js ...) loses its defer/async in a page that has one, and XON exists when the script runs, as at level 0 */
function wf_early(string $h): string {
	$end = stripos($h, '</head>'); if ($end === false) return $h;
	return preg_replace_callback('~<script\b[^>]*>~i', fn($m) => preg_match('~\bsrc\s*=\s*["\']?[^"\'\s>]*xon[\w.-]*\.js~i', $m[0]) ? preg_replace('~\s+(?:defer|async)(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+))?(?=[\s/>])~i', '', $m[0]) : $m[0], substr($h, 0, $end)) . substr($h, $end);
}
/** a layer is a real file inside layers/ ($dir: folder/layers/; symbolic links resolved): one that is a link out of it is never read, run or hashed */
function wf_inside(string $dir, string $n): bool { $r = realpath($dir); $p = realpath($dir . $n); return $r !== false && $p !== false && is_file($p) && strpos($p, $r . '/') === 0; }
function wf_stamp(string $file): string { return gmdate('YmdHi', filemtime($file)); }
/** one path segment at a time, as the browser part does: "/café" -> "/caf%C3%A9" (-_.~ stay, everything else is %XX) */
function wf_encode(string $k): string { return implode('/', array_map('rawurlencode', explode('/', $k))); }
/** the home page address of "url" -> [origin, origin + folder], or null when it is not usable: https://example.com or https://example.com/mysite (the xon-base folder, no other path) */
function wf_site_url($u, string $base): ?array {
	if (!is_string($u) || wf_ctl($u) || !preg_match('~^(https?://[^/\s?#\\\\]+)(/[^\s?#\\\\]*)?$~D', $u, $m)) return null;
	if (rtrim($m[2] ?? '', '/') !== rtrim($base, '/')) return null;
	return [$m[1], $m[1] . rtrim($base, '/')];
}
/** the address of a page for the world: canonical, og:url and sitemap are this one text ("/" or "/about.html"); never for /404 */
function wf_canonical(array $site, string $k): ?string {
	if (empty($site['url']) || $k === '/404') return null;
	return $site['url'][1] . ($k === '/' ? '/' : wf_encode($k) . '.html');
}
/** the share picture as a full address: https:// stays, / + path needs the site address (null without it) */
function wf_image(array $site, ?string $i): ?string {
	if ($i === null || $i === '') return null;
	if ($i[0] !== '/') return $i;
	if (empty($site['url'])) return null;
	return (strpos($i, $site['base']) === 0 ? $site['url'][0] : $site['url'][1]) . $i;
}
/** the sitemap of the listed pages (only with "url"): in the order of wireframes.json, no /404, no noindex, UTF-8, every address escaped for XML.
 *  $shown(k) may say false for a page that cannot be shown (Xonry). -> the file text, or null without "url" */
function wf_sitemap(array $site, ?callable $shown = null): ?string {
	if (empty($site['url'])) return null;
	$o = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
	foreach ($site['pages'] as $k => $p) {
		if ($k === '/404' || preg_match('~(^|[\s,])noindex($|[\s,])~i', (string)($p['robots'] ?? '')) || ($shown && !$shown($k))) continue;
		$o .= '<url><loc>' . htmlspecialchars(wf_canonical($site, $k), ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</loc></url>\n";
	}
	return $o . "</urlset>\n";
}
/** the tags of the head that are the kind $id ("description", "og:title", "canonical", ...): removes them from the head part of a page text */
function wf_drop_head(string $h, array $ids): string {
	$end = stripos($h, '</head>'); if ($end === false) return $h;
	$head = preg_replace_callback('~<(meta|link)((?:\s+[^\s"\'>=/]+(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s"\'>]+))?)*)\s*/?>[ \t]*\R?~i', function ($m) use ($ids) {
		$a = [];
		preg_match_all('~([^\s"\'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s"\'=<>`]+)))?~', $m[2], $at, PREG_SET_ORDER);
		foreach ($at as $y) $a[strtolower($y[1])] = strtolower(trim(($y[2] ?? '') . ($y[3] ?? '') . ($y[4] ?? '')));
		if (strtolower($m[1]) === 'link') $id = ($a['rel'] ?? '') === 'canonical' ? 'canonical' : '';
		else $id = strpos($a['property'] ?? '', 'og:') === 0 ? $a['property'] : ($a['name'] ?? '');
		return in_array($id, $ids, true) ? '' : $m[0];
	}, substr($h, 0, $end));
	return $head . substr($h, $end);
}

/** Reads the folder. -> ['folder','index','layout','pages'=>[addr=>[title,description,layers,layout]],'errors','warnings','php'] */
function wireframes_read(string $folder, bool $check = true): array {
	$folder = rtrim($folder, '/');
	$s = ['folder' => $folder, 'index' => '', 'layout' => [], 'pages' => [], 'errors' => [], 'warnings' => [], 'php' => [], 'base' => '/', 'url' => null, 'urlBad' => false];
	$e = function (string $m) use (&$s) { $s['errors'][] = $m; };
	$w = function (string $m) use (&$s) { $s['warnings'][] = $m; };
	$bad = $check ? $e : $w; // a metadata value that is not usable: level 1 stops; Xonry (level 2) leaves the value out and shows the page
	foreach (['index.html', 'wireframes.json'] as $f) if (!is_file("$folder/$f")) $e("$f: not found in $folder");
	if (!is_dir("$folder/layers")) $e('layers/: not found (the folder of the layer files)');
	if ($s['errors']) return $s;
	$s['index'] = file_get_contents("$folder/index.html");
	$s['base'] = wf_base($s['index']);
	foreach (['</head>', '</body>', '<title>'] as $t) if (stripos($s['index'], $t) === false) $e("index.html: no $t");
	if ($check && preg_match('~<body\b[^>]*>(.*)</body>~is', $s['index'], $b)) { // a wireframes page: the body holds only <noscript> and scripts
		$rest = trim(preg_replace(['~<!--.*?-->~s', '~<noscript\b.*?</noscript\s*>~is', '~<script\b.*?</script\s*>~is'], '', $b[1]));
		if ($rest !== '') $e('index.html: the body holds only <noscript>; put ' . (preg_match('~^<([a-z][a-z0-9-]*)~i', $rest, $t) ? '<' . strtolower($t[1]) . '>' : 'the text') . ' into a layer of the layout');
	}
	$json = json_decode(file_get_contents("$folder/wireframes.json"), true);
	if (!is_array($json)) { $e('wireframes.json: ' . (json_last_error() ? 'not valid JSON (' . json_last_error_msg() . ')' : 'not an object')); return $s; }
	foreach ($json as $k => $_) if (!in_array($k, ['layout', 'pages', 'preload', 'url'], true)) $w("wireframes.json: unknown key \"$k\" is ignored");
	if (array_key_exists('url', $json)) {
		$s['url'] = wf_site_url($json['url'], $s['base']);
		$s['urlBad'] = !$s['url'];
		if (!$s['url']) $bad('wireframes.json: "url" is the address of the home page, https://example.com - no canonical, og:url or sitemap');
	}
	if (empty($json['pages']) || !is_array($json['pages'])) { $e('wireframes.json: "pages" is missing or empty'); return $s; }
	$list = function ($a, string $where, ?array &$gaps = null) use (&$s, $e, $w, $folder, $check): array {
		$out = [];
		if ($a !== null && !is_array($a)) { $e("wireframes.json: ($where) must be a list in [ ], not one string or number"); $gaps[] = "wireframes.json: ($where) must be a list in [ ]"; }
		foreach (is_array($a) ? $a : [] as $raw) {
			$n = wf_name($raw);
			if ($n === '@page') { $out[] = $n; continue; }
			if (!wf_kind($n)) { $e("wireframes.json: \"" . (is_string($raw) ? $raw : json_encode($raw)) . "\" ($where): a layer name has only letters, digits, - _ and ., ends in .html .php .css or .js, and does not leave layers/"); $gaps[] = "wireframes.json lists \"" . (is_string($raw) ? $raw : json_encode($raw)) . "\", which is not a usable name: use letters, digits, - _ and . only (about-us.html, not About Us.html), in the file and in wireframes.json"; continue; }
			if (!is_file("$folder/layers/$n")) { $e("layers/$n: listed in $where but the file does not exist"); $gaps[] = "layers/$n is missing"; continue; }
			$real = realpath("$folder/layers/$n"); if ($check && strpos((string)$real, realpath("$folder/layers") . '/') !== 0) { $e("layers/$n: a link to a file outside layers/ - put the file itself there"); continue; }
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
		if (!wf_page_ok($k)) { $bad("wireframes.json: the page \"" . addcslashes((string)$address, "\0..\37\\") . "\" is not a page address: write it like /about or /a/b (no . or .. part, no \\, no control character) - it is left out"); continue; }
		if (isset($seen[$k])) { $e("wireframes.json: the page $k is written twice (\"$seen[$k]\" and \"$address\")"); continue; }
		$seen[$k] = $address;
		if (is_array($p) && array_is_list($p)) $p = ['layers' => $p];
		if (!is_array($p)) { $e("wireframes.json: the page \"$address\" is neither a list nor an object"); continue; }
		foreach ($p as $f => $_) if (!in_array($f, ['title', 'description', 'keywords', 'image', 'robots', 'layers', 'layout'], true)) $w("wireframes.json: unknown key \"$f\" in page \"$address\" is ignored");
		$m = [];
		foreach (['title', 'description', 'keywords', 'image', 'robots'] as $f) {
			if (!array_key_exists($f, $p) || $p[$f] === '') continue;
			if (!is_string($p[$f])) $bad("wireframes.json: page $k: \"$f\" is text in \" \", not a list or number - it is left out");
			elseif (wf_ctl($p[$f])) $bad("wireframes.json: page $k: \"$f\" holds a control character (a character you cannot see) - it is left out");
			elseif ($f === 'image' && !preg_match('~^(?:https://[^\s\\\\]+|/(?!/)[^\s\\\\]*)$~D', $p[$f])) $bad("wireframes.json: page $k: \"image\" is an address that starts with / or https:// - it is left out");
			else $m[$f] = $p[$f];
		}
		$gaps = [];
		$mine = $list($p['layers'] ?? [], $address, $gaps);
		if (isset($p['layout'])) $lay = $list($p['layout'], "$address layout", $gaps); else { $lay = $s['layout']; $gaps = array_merge($s['layoutGaps'], $gaps); }
		$s['pages'][$k] = ['title' => $m['title'] ?? null, 'description' => $m['description'] ?? null, 'keywords' => $m['keywords'] ?? null, 'image' => $m['image'] ?? null, 'robots' => $m['robots'] ?? null, 'layers' => $mine, 'layout' => $lay, 'gaps' => $gaps];
	}
	if (!$check) return $s; // Xonry at request time: the names are read, the text of every layer is not
	$all = [];
	foreach ($s['pages'] as $k => $p) foreach (array_merge($p['layers'], $p['layout'], $s['layout']) as $n) if ($n !== '@page') $all[$n] = true;
	foreach (array_keys($all) as $n) {
		if (!is_file("$folder/layers/$n") || wf_kind($n) !== 'html') continue;
		[$t, $named, $refused] = wf_named(file_get_contents("$folder/layers/$n"), $s['base']);
		foreach ($refused as $a) $e("layers/$n names $a: a layer names only files of this site, an address that starts with {$s['base']} - it is not loaded (a style sheet from another site goes into index.html)");
		foreach ($named as $f) if (!wf_file_of($folder, $s['base'], $f[1])) $e("layers/$n names {$f[1]}, which does not exist");
		if (wf_947($t)) $e("layers/$n: on...= and a script that is not plain JavaScript are taken out; write data-on-click");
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
function wireframes_page(array $site, string $address, ?callable $runPhp = null, ?callable $allowed = null): array {
	$k = wf_key(parse_url($address, PHP_URL_PATH) ?: '/');
	$status = 200;
	if ($k === '/404' || !isset($site['pages'][$k])) { $status = 404; $k = '/404'; }
	if (!isset($site['pages'][$k])) {
		$h = preg_replace('~<title>.*?</title>~is', '<title>Page not found</title>', $site['index'], 1);
		$h = preg_replace('~<noscript>.*?</noscript>~is', '', $h);
		return ['status' => 404, 'html' => str_ireplace('</body>', "<main id=\"page\" data-wireframe=\"/404\" tabindex=\"-1\"><p>Page not found.</p></main>\n</body>", $h)];
	}
	$p = $site['pages'][$k]; $dir = $site['folder'] . '/layers/';
	$named = []; $gone = [];
	$run = ['lead' => [], 'own' => [], 'trail' => []]; // scripts written in layers, written at the end of the body (as level 0 runs them after the layer is in the page)
	$read = function (string $n, bool $top = false, string $grp = 'own') use ($dir, $runPhp, $site, &$named, &$gone, $allowed, &$run) {
		if (!wf_inside($dir, $n)) { $gone[] = "layers/$n is not a file inside layers/"; return ''; } // (Xonry: a layout layer too; the level 1 tool stops before)
		if (wf_kind($n) === 'php') { if (!$runPhp) throw new RuntimeException("layers/$n needs Xonry (it is PHP)"); $t = (string)$runPhp($dir . $n); }
		else $t = file_get_contents($dir . $n);
		[$t, $files] = wf_named($t, $site['base']);
		[$t, $codes] = wf_split_inline($t); $run[$grp] = array_merge($run[$grp], $codes);
		foreach ($files as $f) {
			$real = wf_file_of($site['folder'], $site['base'], $f[1]);
			if (!$real || ($allowed && !$allowed($real))) $gone[] = "layers/$n names {$f[1]}, which does not exist";
			elseif (!isset($named[$f[1]])) $named[$f[1]] = [$f[0], $real, $f[2], $top];
		}
		return "<!-- layers/$n -->\n" . $t . (substr($t, -1) === "\n" ? '' : "\n");
	};
	$at = array_search('@page', $p['layout'], true); if ($at === false) $at = count($p['layout']);
	$before = array_slice($p['layout'], 0, $at); $after = array_slice($p['layout'], $at + 1);
	$text = function (array $names, bool $top, string $grp) use ($read): string { $o = ''; foreach ($names as $n) if (in_array(wf_kind($n), ['html', 'php'], true)) $o .= $read($n, $top, $grp); return $o; };
	$lead = $text($before, true, 'lead'); $own = $text($p['layers'], false, 'own'); $trail = $text($after, true, 'trail');
	if ($gone) $p['gaps'] = array_merge($p['gaps'] ?? [], $gone);
	if (!empty($p['gaps'])) { $status = 500; $run['own'] = []; $own = '<p role="alert">This page could not be shown: ' . wf_h(implode('; ', array_unique($p['gaps']))) . ".</p>\n"; }
	$title = $p['title'] ?? wf_h1(preg_replace('~^<!-- .*? -->$~m', '', $own));
	if ($title === '') $title = preg_match('~<title>(.*?)</title>~is', $site['index'], $m) ? html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5) : '';
	$stamped = fn(string $n) => $site['base'] . 'layers/' . $n . '?v=' . wf_stamp($dir . $n);
	$h = preg_replace_callback('~<title>.*?</title>~is', fn() => '<title>' . wf_h($title) . '</title>', $site['index'], 1);
	// the metadata of the page: one tag per kind; index.html's tag of a kind the page has its own value for is taken out first (og:title always)
	$meta = ['description' => $p['description'], 'keywords' => $p['keywords'] ?? null, 'robots' => $p['robots'] ?? null];
	$prop = ['og:title' => $title, 'og:description' => $p['description'], 'og:image' => wf_image($site, $p['image'] ?? null)];
	$canon = wf_canonical($site, $k); $prop['og:url'] = $canon;
	$mine = array_keys(array_filter($meta + $prop + ['canonical' => $canon], fn($v) => $v !== null));
	$h = wf_drop_head($h, $mine);
	$head = '';
	foreach ($meta as $n => $v) if ($v !== null) $head .= '<meta name="' . $n . '" content="' . wf_h($v) . "\">\n";
	foreach (['og:title', 'og:description', 'og:image'] as $n) if ($prop[$n] !== null) $head .= '<meta property="' . $n . '" content="' . wf_h($prop[$n]) . "\">\n";
	if ($canon !== null) $head .= '<link rel="canonical" href="' . wf_h($canon) . "\">\n" . '<meta property="og:url" content="' . wf_h($canon) . "\">\n";
	$files = array_merge($p['layout'], $p['layers']);
	foreach ($files as $n) if (wf_kind($n) === 'css') $head .= '<link rel="stylesheet" href="' . wf_h($stamped($n)) . "\">\n";
	$more = '';
	$is = fn(string $a) => preg_match('~(?:src|href)=["\']' . preg_quote($a, '~') . '(?:[?"\'])~', $site['index']) || in_array(ltrim(substr($a, strlen($site['base']) - 1), '/'), array_map(fn($n) => 'layers/' . $n, $files), true);
	foreach ($named as $a => [$js, $real, $media, $top]) {
		if ($is($a)) continue;
		$u = wf_h($a . '?v=' . wf_stamp($real));
		if ($js) $more .= '<script src="' . $u . "\" defer></script>\n";
		else $head .= '<link rel="stylesheet" href="' . $u . '" data-wireframe-style="' . ($top ? 'site' : wf_h(strpos($a, $site['base'] . 'layers/') === 0 ? substr($a, strlen($site['base']) + 7) : $a)) . '"' . ($media !== '' ? ' media="' . wf_h($media) . '"' : '') . ">\n";
	}
	$h = preg_replace_callback('~[ \t]*</head>~i', fn() => $head . '</head>', $h, 1);
	$h = preg_replace('~<noscript>.*?</noscript>~is', '', $h);
	$tail = $lead . '<main id="page" data-wireframe="' . wf_h($k) . "\" tabindex=\"-1\">\n" . $own . "</main>\n" . $trail;
	foreach ($files as $n) if (wf_kind($n) === 'js') $tail .= '<script src="' . wf_h($stamped($n)) . "\" defer></script>\n";
	$all = array_merge($run['lead'], $run['trail'], $run['own']); // the order of level 0: the layout, then the page's own layers
	foreach ($all as [$c, $mod]) $tail .= '<script' . ($mod ? ' type="module"' : '') . '>' . $c . "</script>\n";
	$tail .= $more;
	if (stripos($h, 'content-security-policy') !== false) { // the hashes of this page, then of the other pages' written layers (a click or Back shows them in this page, under this page's policy)
		$codes = []; // only the text of static .html layers is hashed: what a .php layer prints (it may carry a query value) never gets a hash
		foreach ($site['pages'] as $p2) foreach (array_unique(array_merge($p2['layout'], $p2['layers'])) as $n) if ($n !== '@page' && wf_kind($n) === 'html' && wf_inside($dir, $n)) $codes = array_merge($codes, wf_inline((string)file_get_contents($dir . $n)));
		$h = wf_csp_hashes($h, $codes);
	}
	if ($all) $h = wf_early($h);
	$h = preg_replace_callback('~[ \t]*</body>~i', fn() => $tail . '</body>', $h, 1);
	return ['status' => $status, 'html' => $h];
}

/** a page address the tools may write and list: no . or .. part (also written %2e), no \, no control character (tab and line feed too) */
function wf_page_ok(string $k): bool {
	if (strpos($k, '\\') !== false || preg_match('~[\x00-\x1f\x7f]~', $k) || wf_ctl($k)) return false;
	foreach (explode('/', $k) as $x) if (in_array(strtolower(rawurldecode($x)), ['.', '..'], true)) return false;
	return true;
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
	$out = []; $copy = [];
	if (!$err) foreach ($site['pages'] as $k => $_) { try { $out[wf_file($k)] = wireframes_page($site, $k)['html']; } catch (Throwable $t) { $err[] = $t->getMessage(); } }
	if (!$err) foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($folder, FilesystemIterator::SKIP_DOTS)) as $f) {
		$rel = substr($f->getPathname(), strlen($folder) + 1);
		if ($rel === 'wireframes.php' || strpos($rel, 'publish/') === 0 || $rel[0] === '.' || strpos($rel, '/.') !== false || !$f->isFile()) continue;
		$real = realpath($f->getPathname()); // a link to a file outside the folder is never published
		if ($real === false || strpos($real, $folder . '/') !== 0) $err[] = "$rel: a link to a file outside the folder - put the file itself there"; else $copy[$rel] = $real;
	}
	foreach ($site['warnings'] as $m) fwrite(STDERR, "warning: $m\n");
	if ($err) { foreach ($err as $m) fwrite(STDERR, "$m\n"); return 1; }
	if (is_dir($pub)) wf_rmtree($pub); else mkdir($pub);
	file_put_contents("$pub/$note", "This folder was written by wireframes.php from the folder above it. Change the files there, not here, and run the command again. You may delete this folder at any time.\n");
	$n = 0;
	foreach ($copy as $rel => $real) { @mkdir(dirname("$pub/$rel"), 0777, true); copy($real, "$pub/$rel"); $n++; }
	$top = realpath($pub) . '/';
	foreach ($out as $file => $html) { @mkdir(dirname("$pub/$file"), 0777, true); if (strpos((string)realpath(dirname("$pub/$file")) . '/', $top) === 0) file_put_contents("$pub/$file", $html); } // (never outside publish/)
	$map = wf_sitemap($site);
	if ($map === null && !$site['urlBad']) fwrite(STDERR, "note: no \"url\" in wireframes.json, so no sitemap.xml and no canonical, og:url or og:image address (add \"url\": \"https://example.com\")\n");
	elseif ($map !== null && is_file("$folder/sitemap.xml")) fwrite(STDERR, "note: sitemap.xml is yours, so none is written (the one you wrote is copied)\n");
	elseif ($map !== null) file_put_contents("$pub/sitemap.xml", $map);
	fwrite(STDOUT, "publish/: " . count($out) . " pages written, $n files copied\n");
	return 0;
}
if (PHP_SAPI === 'cli' && isset($argv[0]) && realpath($argv[0]) === __FILE__) exit(wf_main($argv));
