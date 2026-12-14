import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { createTranslator, koreanMessages, localizedError, resolveLanguage, translate } from '../../src/lib/i18n-core.ts';

test('the primary device language selects Korean independently of region and other preferred languages', () => {
  for (const languageTag of ['ko', 'ko-KR', 'ko-US', 'KO_kr']) {
    assert.equal(resolveLanguage([{ languageTag }]), 'ko');
  }
  assert.equal(resolveLanguage([{ languageCode: 'ko', languageTag: 'ko-CA' }]), 'ko');
  assert.equal(resolveLanguage([{ languageCode: 'en', languageTag: 'en-KR' }, { languageCode: 'ko' }]), 'en');
  assert.equal(resolveLanguage([{ languageTag: 'ja-JP' }, { languageTag: 'ko-KR' }]), 'en');
  for (const value of [undefined, null, [], [{}]]) assert.equal(resolveLanguage(value), 'en');
});

test('the first render can resolve Korean synchronously, with English fallback and no translation request', () => {
  const korean = createTranslator(resolveLanguage([{ languageCode: 'ko' }]));
  const english = createTranslator(resolveLanguage([{ languageCode: 'en' }]));
  assert.equal(korean.t('Home'), koreanMessages.Home);
  assert.notEqual(korean.t('Home'), 'Home');
  assert.equal(korean.locale, 'ko-KR');
  assert.equal(english.t('Home'), 'Home');
  assert.equal(korean.t('An untranslated future message'), 'An untranslated future message');
  assert.equal(korean.t('constructor'), 'constructor');
  assert.equal(korean.t('__proto__'), '__proto__');
});

test('translations retain every named placeholder and interpolate user content only once', () => {
  const fields = text => [...new Set([...text.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g)].map(m => m[1]))].sort();
  for (const [source, korean] of Object.entries(koreanMessages)) {
    assert.ok(korean.trim(), `Empty translation: ${source}`);
    assert.deepEqual(fields(korean), fields(source), `Changed placeholders: ${source}`);
  }
  const name = 'Home {name} $& <b>노브</b>';
  const values = { name };
  assert.ok(translate('ko', '{name} Mix', values).includes(name));
  assert.equal(translate('en', '{name} Mix', values), `${name} Mix`);
  assert.deepEqual(values, { name });
  assert.ok(translate('ko', '{name} Mix').includes('{name}'));
});

test('errors explain known failures in Korean and use a localized fallback for unknown SDK text', () => {
  const source = 'Connection interrupted. Please check your connection and try again.';
  assert.equal(localizedError('ko', new Error(source)), koreanMessages[source]);
  assert.equal(localizedError('en', new Error(source)), source);
  const unknown = new Error('An SDK failure code not present in the app catalog');
  assert.equal(localizedError('ko', unknown), koreanMessages['Something went wrong. Please try again.']);
  assert.equal(localizedError('en', unknown), unknown.message);
  assert.equal(localizedError('ko', '다시 시도해 주세요.'), '다시 시도해 주세요.');
});

test('every literal translation call has a Korean entry', () => {
  const root = path.resolve('src');
  const missing = [];
  const literals = expression => !expression ? []
    : ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression) ? [expression]
    : ts.isConditionalExpression(expression) ? [...literals(expression.whenTrue), ...literals(expression.whenFalse)]
    : ts.isBinaryExpression(expression) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(expression.operatorToken.kind) ? [...literals(expression.left), ...literals(expression.right)] : [];
  for (const relative of fs.readdirSync(root, { recursive: true })) {
    if (!/\.tsx?$/.test(relative) || relative.startsWith('lib/locales/')) continue;
    const file = path.join(root, relative), source = fs.readFileSync(file, 'utf8');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    function visit(node) {
      if (ts.isCallExpression(node) && /^(t|translateDevice)$/.test(node.expression.getText(tree))) {
        for (const key of literals(node.arguments[0])) {
          if (!Object.hasOwn(koreanMessages, key.text)) missing.push(`${relative}:${tree.getLineAndCharacterOfPosition(key.getStart(tree)).line + 1} ${key.text}`);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
  assert.deepEqual(missing, []);
});

test('native app configuration advertises both languages and localizes permission prompts', () => {
  const { expo } = JSON.parse(fs.readFileSync('app.json', 'utf8'));
  const localization = expo.plugins.find(plugin => Array.isArray(plugin) && plugin[0] === 'expo-localization');
  assert.deepEqual(localization[1].supportedLocales, ['en', 'ko']);
  assert.equal(expo.ios.infoPlist.CFBundleAllowMixedLocalizations, true);
  const english = JSON.parse(fs.readFileSync(expo.locales.en, 'utf8'));
  const korean = JSON.parse(fs.readFileSync(expo.locales.ko, 'utf8'));
  assert.equal(korean.ios.CFBundleDisplayName, 'Coverlane');
  for (const key of ['NSPhotoLibraryUsageDescription', 'NSPhotoLibraryAddUsageDescription', 'NSLocalNetworkUsageDescription']) {
    assert.ok(english.ios[key]);
    assert.match(korean.ios[key], /[\uac00-\ud7af]/);
  }
});
