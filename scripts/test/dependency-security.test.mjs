import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const backendRequire = createRequire(
  new URL('../../apps/backend/package.json', import.meta.url),
);
const cliRequire = createRequire(
  backendRequire.resolve('@nestjs/cli/package.json'),
);
const pluginRequire = createRequire(
  cliRequire.resolve('fork-ts-checker-webpack-plugin/package.json'),
);
const merge = pluginRequire('deepmerge');
const expressRequire = createRequire(
  backendRequire.resolve('express/package.json'),
);
const qs = expressRequire('qs');

const desktopRequire = createRequire(
  new URL('../../apps/desktop/package.json', import.meta.url),
);
const builder = createRequire(desktopRequire.resolve('electron-builder'));
const packager = createRequire(builder.resolve('app-builder-lib'));

test('임시 폴더에서도 전역 도구 없이 고정한 설치 빌더를 실행함', async (t) => {
  const version = execFileSync(
    process.execPath,
    [desktopRequire.resolve('./scripts/build-installer.mjs'), '--version'],
    {
      cwd: await workspace(t),
      env: { ...process.env, PATH: '' },
      encoding: 'utf8',
    },
  );
  assert.equal(
    version.trim(),
    desktopRequire('./package.json').devDependencies['electron-builder'],
  );
});

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'control-packaging-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('설치 도구가 사용하는 스트림으로 앱을 묶고 원본 내용을 꺼냄', async (t) => {
  const dir = await workspace(t);
  const asar = packager('@electron/asar');
  const archive = join(dir, 'app.asar');
  const file = join(dir, 'package.json');
  const content = JSON.stringify({ name: 'example', description: '설치 확인' });
  await writeFile(file, content);
  await asar.createPackageFromStreams(archive, [
    {
      type: 'file',
      path: 'package.json',
      stat: await stat(file),
      unpacked: false,
      streamGenerator: () => createReadStream(file),
    },
  ]);
  assert.equal(
    asar.extractFile(archive, 'package.json').toString('utf8'),
    content,
  );
});

test('설치 도구의 압축 파일에서 첫 디렉터리를 제거하고 앱을 복원함', async (t) => {
  const dir = await workspace(t);
  const tar = packager('tar');
  const file = join(dir, 'app.tar');
  const cwd = join(dir, 'app');
  const target = join(dir, 'unpacked');
  await mkdir(cwd);
  await mkdir(target);
  await writeFile(join(cwd, 'main.js'), 'example');
  await tar.create({ cwd, file, portable: true, prefix: 'example' }, ['.']);
  await tar.extract({ cwd: target, file, strip: 1 });
  assert.equal(await readFile(join(target, 'main.js'), 'utf8'), 'example');
});

test('설치 도구가 앱 정보 목록(plist)을 만들고 한글과 함께 다시 읽음', () => {
  const plist = packager('plist');
  const info = {
    CFBundleName: '설치 확인',
    CFBundleVersion: '1.7.1',
    LSUIElement: true,
    CFBundleURLTypes: [{ CFBundleURLSchemes: ['example'] }],
  };
  assert.deepEqual(
    JSON.parse(JSON.stringify(plist.parse(plist.build(info)))),
    info,
  );
});

test('화면 시험 환경의 문서 해석기가 한글과 짝이 깨진 문자를 처리함', () => {
  const frontend = createRequire(
    new URL('../../apps/frontend/package.json', import.meta.url),
  );
  const { parseFragment, serialize } = createRequire(frontend.resolve('jsdom'))(
    'parse5',
  );
  assert.equal(serialize(parseFragment('<p>확인</p>')), '<p>확인</p>');
  assert.match(serialize(parseFragment('<p>\uDC00\uDC00끝</p>')), /끝<\/p>$/);
});

test('네이티브 모듈 설치에 쓰는 헤더 압축을 풀 때 필터와 상위 경로 제거를 유지함', async (t) => {
  const dir = await workspace(t);
  const rebuild = createRequire(desktopRequire.resolve('@electron/rebuild'));
  const runner = rebuild('node-gyp')();
  runner.parseArgv(['node', 'node-gyp', 'rebuild']);
  assert.equal(runner.todo[0].name, 'rebuild');
  const gyp = createRequire(rebuild.resolve('node-gyp'));
  const tar = gyp('tar');
  const target = join(dir, 'headers');
  const archive = join(dir, 'source.tar.gz');
  await mkdir(target);
  await mkdir(join(dir, 'source'));
  await writeFile(join(dir, 'source', 'example.h'), 'example');
  await writeFile(join(dir, 'source', 'notes.txt'), 'notes');
  await tar.create({ file: archive, gzip: true, cwd: dir }, ['source']);
  await tar.extract({
    input: createReadStream(archive),
    strip: 1,
    cwd: target,
    filter: (name) => name.endsWith('.h'),
  });
  assert.equal(await readFile(join(target, 'example.h'), 'utf8'), 'example');
  await assert.rejects(stat(join(target, 'notes.txt')), { code: 'ENOENT' });
});

test('컨테이너 클라이언트의 메시지를 한글과 함께 직렬화하고 다시 읽음', () => {
  const docker = createRequire(backendRequire.resolve('dockerode'));
  const protobuf = docker('protobufjs');
  const type = protobuf
    .parse(
      'syntax="proto3"; message Status { string label = 1; uint32 count = 2; }',
    )
    .root.lookupType('Status');
  const input = { label: '실행 중', count: 3 };
  const encoded = type.encode(input).finish();
  assert.deepEqual(type.toObject(type.decode(encoded)), input);
});

test('실제 플러그인이 검증한 로컬 보완 사본을 사용함', () => {
  const resolved = pluginRequire('deepmerge/package.json');
  assert.equal(resolved.name, '@kscold-control/deepmerge-safe');
  assert.equal(resolved.version, '4.3.1-patched.1');
});

test('null prototype와 원본/대상의 __proto__ 키가 결과에 권한을 주입하지 못함', () => {
  const payload = JSON.parse(
    '{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"polluted":true}},"prototype":{"secret":true},"safe":1}',
  );
  for (const target of [
    {},
    Object.create(null),
    JSON.parse('{"__proto__":{"isAdmin":true}}'),
  ]) {
    for (const result of [merge(target, payload), merge(payload, target)]) {
      assert.equal(Object.getPrototypeOf(result), Object.prototype);
      assert.equal(result.isAdmin, undefined);
      assert.equal(result.polluted, undefined);
      assert.equal(Object.hasOwn(result, '__proto__'), false);
      assert.equal(Object.hasOwn(result, 'constructor'), false);
      assert.equal(Object.hasOwn(result, 'prototype'), false);
    }
  }
  for (const placeholder of [null, undefined, 0, 'default']) {
    const result = merge({ session: placeholder }, { session: payload });
    assert.equal(result.session.isAdmin, undefined);
    assert.equal(result.session.safe, 1);
  }
  assert.equal(
    merge({ items: [] }, { items: [payload] }).items[0].isAdmin,
    undefined,
  );
  assert.equal({}.isAdmin, undefined);
});

test('기존 플러그인 설정과 deepmerge 옵션의 동작을 보존함', () => {
  const first = {
    typescript: {
      configOverwrite: { compilerOptions: { paths: { '@app/*': ['src/*'] } } },
    },
    issue: { include: ['src'] },
  };
  const second = {
    typescript: { memoryLimit: 2048 },
    issue: { include: ['tests'] },
  };
  const result = merge(first, second);
  assert.deepEqual(result.issue.include, ['src', 'tests']);
  assert.deepEqual(
    result.typescript.configOverwrite,
    first.typescript.configOverwrite,
  );
  assert.equal(result.typescript.memoryLimit, 2048);
  assert.notEqual(
    result.typescript.configOverwrite,
    first.typescript.configOverwrite,
  );
  assert.deepEqual(merge.all([{ a: 1 }, { b: 2 }]), { a: 1, b: 2 });
  assert.throws(() => merge.all({}));
  assert.deepEqual(merge([1], [2], { arrayMerge: (_a, b) => b }), [2]);
  const custom = merge(
    { x: { a: 1 } },
    { x: { b: 2 } },
    { customMerge: () => () => 'custom' },
  );
  assert.equal(custom.x, 'custom');
  const object = { x: 1 };
  assert.equal(merge({}, { object }, { clone: false }).object, object);
  assert.equal(
    merge({}, { object }, { isMergeableObject: () => false }).object,
    object,
  );
  const symbol = Symbol('config');
  assert.equal(merge({}, { [symbol]: 3 })[symbol], 3);
  for (const value of [
    new Date(),
    /test/,
    { $$typeof: Symbol.for('react.element') },
  ]) {
    assert.equal(merge({}, { value }).value, value);
  }
});

test('qs comma 문자열화의 비정상 toString 입력을 처리함', () => {
  for (const encodeValuesOnly of [false, true]) {
    assert.doesNotThrow(() =>
      qs.stringify(JSON.parse('{"a":[{"toString":"x"}]}'), {
        arrayFormat: 'comma',
        encodeValuesOnly,
      }),
    );
  }
  assert.equal(
    qs.stringify({ a: ['one', 'two'] }, { arrayFormat: 'comma' }),
    'a=one%2Ctwo',
  );
});
