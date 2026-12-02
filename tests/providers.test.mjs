// provider 工厂、Provider→Model 级联与 System One payload 的单元测试。
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  PROVIDER_NAMES,
  MOCK_MODEL,
  DEPRECATED_MODELS,
  IMAGE_MODELS,
  getModelDeprecation,
  isImageCapableModel,
  providerModels,
  resolveModelForProvider,
  buildDecisionEndpoint,
  createProvider,
  normalizeProviderName,
  ProviderConfigError,
} from '../server/providers/index.mjs';
import { buildSystemOnePayload } from '../server/providers/systemone.mjs';
import {
  DEFAULT_BAMBOONODE_MODELS,
  DEFAULT_CLOUDFLARE_MODELS,
  DEFAULT_JEVMODEL_MODELS,
} from '../server/lib/env.mjs';

const CFG = {
  models: ['decision-model', 'decision-model-preview'],
  model: 'decision-model',
  bamboonodeModels: ['startlux-decision-27b-autothink'],
  jevModels: ['jev-preview', 'jev-latest'],
  cloudflareModels: ['clef-omni'],
  minaraModels: ['DMIND/Kairos'],
};

const isProviderError = (code) => (error) => error instanceof ProviderConfigError && error.code === code;

test('provider 列表：dashscope + bamboonode + jev + cloudflare + minara + mock', () => {
  assert.deepEqual([...PROVIDER_NAMES], ['dashscope', 'bamboonode', 'jev', 'cloudflare', 'minara', 'mock']);
  // 旧配置名与 kairos 别名兼容归一，不改变对外 provider 列表
  assert.equal(normalizeProviderName('systemone'), 'dashscope');
  assert.equal(normalizeProviderName('kairos'), 'minara');
});

test('providerModels 给出级联映射', () => {
  assert.deepEqual(providerModels(CFG), {
    dashscope: ['decision-model', 'decision-model-preview'],
    bamboonode: ['startlux-decision-27b-autothink'],
    jev: ['jev-preview', 'jev-latest'],
    cloudflare: ['clef-omni'],
    minara: ['DMIND/Kairos'],
    mock: ['mock-rule-v1'],
  });
  // 未传外部模型时使用默认网关模型
  assert.deepEqual(providerModels({}).dashscope, ['decision-model', 'decision-model-preview']);
  assert.deepEqual(providerModels({ models: ['x'] }).bamboonode, [...DEFAULT_BAMBOONODE_MODELS]);
  assert.deepEqual(providerModels({ models: ['x'] }).jev, [...DEFAULT_JEVMODEL_MODELS]);
  assert.deepEqual(providerModels({ models: ['x'] }).cloudflare, [...DEFAULT_CLOUDFLARE_MODELS]);
  assert.deepEqual(providerModels({ models: ['x'] }).minara, ['DMIND/Kairos']);
});

test('resolveModelForProvider：缺省取该 provider 的默认模型', () => {
  assert.equal(resolveModelForProvider('dashscope', '', CFG), 'decision-model');
  assert.equal(resolveModelForProvider('dashscope', 'decision-model-preview', CFG), 'decision-model-preview');
  assert.equal(resolveModelForProvider('systemone', '', CFG), 'decision-model');
  assert.equal(resolveModelForProvider('bamboonode', '', CFG), 'startlux-decision-27b-autothink');
  assert.equal(resolveModelForProvider('jev', '', CFG), 'jev-preview');
  assert.equal(resolveModelForProvider('cloudflare', '', CFG), 'clef-omni');
  assert.equal(resolveModelForProvider('minara', '', CFG), 'DMIND/Kairos');
  assert.equal(resolveModelForProvider('kairos', '', CFG), 'DMIND/Kairos');
  assert.equal(resolveModelForProvider('mock', '', CFG), MOCK_MODEL);
});

test('模型即将下线标记与多模态能力声明', () => {
  const previewDep = getModelDeprecation('decision-model-preview');
  assert.equal(previewDep?.status, 'deprecated');
  assert.equal(previewDep?.replacement, 'decision-model');
  assert.equal(DEPRECATED_MODELS['decision-model-preview'], previewDep);
  assert.equal(getModelDeprecation('decision-model'), null);

  assert.deepEqual([...IMAGE_MODELS], ['decision-model', 'clef-omni', 'DMIND/Kairos']);
  assert.equal(isImageCapableModel('decision-model'), true);
  assert.equal(isImageCapableModel('clef-omni'), true);
  assert.equal(isImageCapableModel('DMIND/Kairos'), true);
  assert.equal(isImageCapableModel('decision-model-preview'), false);

  const ga = createProvider({
    provider: 'dashscope',
    apiKey: 'sk-test',
    workspaceId: 'llm-test',
    model: 'decision-model',
  });
  assert.equal(ga.model, 'decision-model');
  assert.equal(ga.supportsImages, true);

  const preview = createProvider({
    provider: 'dashscope',
    apiKey: 'sk-test',
    workspaceId: 'llm-test',
    model: 'decision-model-preview',
  });
  assert.equal(preview.model, 'decision-model-preview');
  assert.equal(preview.supportsImages, false);
});

test('resolveModelForProvider：拒绝跨 provider 的模型组合', () => {
  assert.throws(
    () => resolveModelForProvider('mock', 'decision-model-preview', CFG),
    isProviderError('MODEL_NOT_ALLOWED'),
  );
  assert.throws(
    () => resolveModelForProvider('dashscope', 'mock-rule-v1', CFG),
    isProviderError('MODEL_NOT_ALLOWED'),
  );
  assert.throws(
    () => resolveModelForProvider('bamboonode', 'decision-model-preview', CFG),
    isProviderError('MODEL_NOT_ALLOWED'),
  );
  assert.throws(
    () => resolveModelForProvider('jev', 'startlux-decision-27b-autothink', CFG),
    isProviderError('MODEL_NOT_ALLOWED'),
  );
  assert.throws(
    () => resolveModelForProvider('cloudflare', 'jev-preview', CFG),
    isProviderError('MODEL_NOT_ALLOWED'),
  );
  assert.throws(
    () => resolveModelForProvider('dashscope', 'clef-omni', CFG),
    isProviderError('MODEL_NOT_ALLOWED'),
  );
  assert.throws(() => resolveModelForProvider('unknown-provider', '', CFG), isProviderError('UNKNOWN_PROVIDER'));
});

test('buildDecisionEndpoint：/v1 补 /systemone，已带则不重复', () => {
  assert.equal(
    buildDecisionEndpoint('https://api.bamboonode.dev/v1/'),
    'https://api.bamboonode.dev/v1/systemone',
  );
  assert.equal(
    buildDecisionEndpoint('https://api.bamboonode.dev/v1/systemone'),
    'https://api.bamboonode.dev/v1/systemone',
  );
  assert.equal(
    buildDecisionEndpoint('https://minara.cloud'),
    'https://minara.cloud/v1/systemone',
  );
  assert.equal(buildDecisionEndpoint(''), '');
});

test('minara / kairos provider：System One 端点、task_profile、assets 图片格式与错误解包', async () => {
  let capturedUrl = '';
  let capturedBody = null;
  const provider = createProvider({
    provider: 'kairos',
    apiKey: 'sk-minara-test',
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedBody = JSON.parse(init.body);
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        text: async () =>
          JSON.stringify({
            model: 'kairos',
            answers: {
              direction: {
                choice: 'bullish',
                probabilities: { bullish: 0.88, bearish: 0.05, neutral: 0.07 },
                confidence: 0.88,
              },
            },
            usage: { input_tokens: 180, output_tokens: 0 },
          }),
      };
    },
  });
  assert.equal(provider.name, 'minara');
  assert.equal(provider.model, 'DMIND/Kairos');
  assert.equal(provider.supportsImages, true);

  const res = await provider.judge('NVDA beats earnings expectations by 20%', {
    labelMode: 'multiclass',
    taskSpec: {
      question: { key: 'direction', instructions: 'Pick market direction' },
      labels: [
        { code: 'bullish', label: '看涨' },
        { code: 'bearish', label: '看跌' },
        { code: 'neutral', label: '中性' },
      ],
    },
    images: [{ content_type: 'image/jpeg', base64: 'AAAA' }],
  });
  assert.equal(capturedUrl, 'https://minara.cloud/v1/systemone');
  assert.equal(capturedBody.model, 'DMIND/Kairos');
  assert.equal(capturedBody.task_profile, 'general');
  assert.equal(capturedBody.assets?.img_1?.type, 'image');
  assert.equal(capturedBody.assets?.img_1?.format, 'jpeg');
  assert.equal(capturedBody.assets?.img_1?.data_base64, 'AAAA');
  assert.equal(capturedBody.state?.image_asset, 'img_1');
  assert.equal(capturedBody.images, undefined);
  assert.equal(res.verdict?.label, 'bullish');
  assert.equal(res.tokens?.total, 180);
});

test('createProvider：jev 使用官方网关 key / endpoint / 模型', () => {
  const provider = createProvider({
    provider: 'jev',
    apiKey: 'jevm-test',
    baseUrl: 'https://api.typesafe.ai/v1',
    model: 'jev-preview',
  });
  assert.equal(provider.name, 'jev');
  assert.equal(provider.model, 'jev-preview');
  assert.equal(provider.endpoint, 'https://api.typesafe.ai/v1/systemone');
  assert.equal(provider.simulated, false);
});

test('createProvider：bamboonode 使用网关 key / endpoint / 模型', () => {
  const provider = createProvider({
    provider: 'bamboonode',
    apiKey: 'sk-test',
    baseUrl: 'https://api.bamboonode.dev/v1',
    model: 'typesafe/jev-1.14',
    fetchImpl: async () => ({ ok: false, status: 500, text: async () => '' }),
  });
  assert.equal(provider.name, 'bamboonode');
  assert.equal(provider.model, 'typesafe/jev-1.14');
  assert.equal(provider.endpoint, 'https://api.bamboonode.dev/v1/systemone');
  assert.equal(provider.simulated, false);
});

test('createProvider：cloudflare 使用 Workers AI REST endpoint / token / clef-omni', () => {
  const accountId = '0123456789abcdef0123456789abcdef';
  const provider = createProvider({
    provider: 'cloudflare',
    apiToken: 'cf-test-token',
    accountId,
    model: 'clef-omni',
  });
  assert.equal(provider.name, 'cloudflare');
  assert.equal(provider.model, 'clef-omni');
  assert.equal(
    provider.endpoint,
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/cloudflare/clef-omni`,
  );
  assert.equal(provider.simulated, false);
  // 未显式指定模型时使用 CLOUDFLARE_MODELS 默认值
  assert.equal(createProvider({ provider: 'cloudflare', apiToken: 't', accountId }).model, 'clef-omni');
});

test('createProvider：cloudflare 缺凭据时给出明确错误码', () => {
  assert.throws(
    () => createProvider({ provider: 'cloudflare' }),
    isProviderError('MISSING_API_KEY'),
  );
  assert.throws(
    () => createProvider({ provider: 'cloudflare', apiToken: 't' }),
    isProviderError('MISSING_ACCOUNT_ID'),
  );
});

test('createProvider：缺 key/workspace 给出明确错误码', () => {
  assert.throws(() => createProvider({ provider: 'unknown-provider' }), isProviderError('UNKNOWN_PROVIDER'));
  assert.throws(() => createProvider({ provider: 'dashscope', apiKey: '' }), isProviderError('MISSING_API_KEY'));
  assert.throws(
    () => createProvider({ provider: 'dashscope', apiKey: 'sk-test' }),
    isProviderError('MISSING_WORKSPACE'),
  );
  // 旧配置名仍然可以创建
  assert.throws(() => createProvider({ provider: 'systemone', apiKey: '' }), isProviderError('MISSING_API_KEY'));
  assert.throws(
    () => createProvider({ provider: 'bamboonode', apiKey: '' }),
    isProviderError('MISSING_API_KEY'),
  );
  assert.throws(() => createProvider({ provider: 'jev', apiKey: '' }), isProviderError('MISSING_API_KEY'));
});

test('createProvider：mock 不依赖 key，模型固定为 mock-rule-v1', () => {
  const provider = createProvider({ provider: 'mock' });
  assert.equal(provider.name, 'mock');
  assert.equal(provider.model, MOCK_MODEL);
  assert.equal(provider.simulated, true);
});

test('System One payload 的 model 可覆盖，问题数随 ensemble 变化', () => {
  const ensemble = buildSystemOnePayload('测试文本', { model: 'typesafe/jev-1.14' });
  assert.equal(ensemble.model, 'typesafe/jev-1.14');
  assert.equal(ensemble.state, '测试文本');
  assert.deepEqual(Object.keys(ensemble.questions).sort(), ['attack', 'category', 'harmful', 'severity']);

  const pure = buildSystemOnePayload('测试文本', { ensemble: false, model: 'x' });
  assert.deepEqual(Object.keys(pure.questions).sort(), ['category', 'severity']);
  assert.equal(pure.model, 'x');
});
