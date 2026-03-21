import type {
  GraphData,
  Node,
  QuestionBank,
  QuestionChoice,
  QuestionItem,
} from '@/types';

type FeQuestionType = {
  type_name?: string;
  questions?: FeQuestion[];
};

type FeQuestion = {
  no?: number;
  title?: string;
  source?: string;
  question_text?: string;
  question_imgs?: string[];
  choices?: FeChoice[];
  answer?: string;
  explanation?: string;
  explanation_imgs?: string[];
};

type FeChoice = {
  label?: string;
  text?: string;
  img?: string | null;
};

type FeSubcategory = {
  subcategory_id?: number;
  subcategory?: string;
  question_types?: FeQuestionType[];
};

type FeCategory = {
  category_id?: number;
  category?: string;
  subcategories?: FeSubcategory[];
};

type FeDomain = {
  domain?: string;
  categories?: FeCategory[];
};

export interface FeSikenBundle {
  graphData: GraphData;
  questionBank: QuestionBank;
}

function makeNode(
  id: string,
  name: string,
  children?: Node[],
  overrides?: Partial<Pick<Node, 'current' | 'total' | 'collapsed'>>
): Node {
  const node: Node = {
    id,
    name,
    current: overrides?.current ?? 0,
    total: overrides?.total ?? 0,
    collapsed: overrides?.collapsed ?? false,
  };

  if (children && children.length > 0) {
    node.children = children;
  }

  return node;
}

function toDomainNode(
  domainIndex: number,
  domain: FeDomain,
  questionBank: QuestionBank
): Node | null {
  if (!domain.domain) return null;

  const categoryNodes = (domain.categories ?? [])
    .map((category) => toCategoryNode(domainIndex, category, questionBank))
    .filter((n): n is Node => Boolean(n));

  return makeNode(`domain-${domainIndex + 1}`, domain.domain, categoryNodes, {
    collapsed: false,
  });
}

function toCategoryNode(
  domainIndex: number,
  category: FeCategory,
  questionBank: QuestionBank
): Node | null {
  if (typeof category.category_id !== 'number' || !category.category) {
    return null;
  }

  const subNodes = (category.subcategories ?? [])
    .map((subcategory) =>
      toSubcategoryNode(
        domainIndex,
        category.category_id!,
        subcategory,
        questionBank
      )
    )
    .filter((n): n is Node => Boolean(n));

  return makeNode(
    `domain-${domainIndex + 1}-cat-${category.category_id}`,
    category.category,
    subNodes,
    {
      collapsed: true,
    }
  );
}

function toSubcategoryNode(
  domainIndex: number,
  categoryId: number,
  subcategory: FeSubcategory,
  questionBank: QuestionBank
): Node | null {
  if (
    typeof subcategory.subcategory_id !== 'number' ||
    !subcategory.subcategory
  ) {
    return null;
  }

  const typeNodes = (subcategory.question_types ?? [])
    .map((qType, idx) =>
      toTypeNode(
        domainIndex,
        categoryId,
        subcategory.subcategory_id!,
        idx,
        qType,
        questionBank
      )
    )
    .filter((n): n is Node => Boolean(n));

  return makeNode(
    `domain-${domainIndex + 1}-cat-${categoryId}-sub-${
      subcategory.subcategory_id
    }`,
    subcategory.subcategory,
    typeNodes,
    { collapsed: true }
  );
}

function toTypeNode(
  domainIndex: number,
  categoryId: number,
  subcategoryId: number,
  typeIndex: number,
  qType: FeQuestionType,
  questionBank: QuestionBank
): Node | null {
  if (!qType.type_name) return null;

  const nodeId = `domain-${
    domainIndex + 1
  }-cat-${categoryId}-sub-${subcategoryId}-type-${typeIndex + 1}`;
  questionBank[nodeId] = mapQuestions(nodeId, qType.questions ?? []);

  return makeNode(nodeId, qType.type_name, undefined, {
    current: 0,
    total: Array.isArray(qType.questions) ? qType.questions.length : 0,
    collapsed: false,
  });
}

function mapQuestions(
  typeNodeId: string,
  questions: FeQuestion[]
): QuestionItem[] {
  const result: QuestionItem[] = [];

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const no = typeof q.no === 'number' ? q.no : i + 1;
    const title = typeof q.title === 'string' ? q.title : `Question ${no}`;
    const questionText =
      typeof q.question_text === 'string' ? q.question_text : '';

    const choices = mapChoices(q.choices ?? []);

    result.push({
      id: `${typeNodeId}::q-${no}`,
      no,
      title,
      source: typeof q.source === 'string' ? q.source : undefined,
      questionText,
      questionImages: normalizeImages(q.question_imgs),
      choices,
      answer: typeof q.answer === 'string' ? q.answer : undefined,
      explanation:
        typeof q.explanation === 'string' ? q.explanation : undefined,
      explanationImages: normalizeImages(q.explanation_imgs),
    });
  }

  return result;
}

function mapChoices(choices: FeChoice[]): QuestionChoice[] {
  const result: QuestionChoice[] = [];
  for (const choice of choices) {
    if (!choice || typeof choice.label !== 'string') continue;
    result.push({
      label: choice.label,
      text: typeof choice.text === 'string' ? choice.text : '',
      img:
        typeof choice.img === 'string' || choice.img === null
          ? choice.img
          : undefined,
    });
  }
  return result;
}

function normalizeImages(images: unknown): string[] {
  if (!Array.isArray(images)) return [];
  return images
    .filter((img): img is string => typeof img === 'string' && img.length > 0)
    .map((img) => {
      const normalized = img.replace(/\\/g, '/');
      return normalized.startsWith('/') ? normalized : `/${normalized}`;
    });
}

export function buildFeSikenBundle(input: unknown): FeSikenBundle {
  const questionBank: QuestionBank = {};

  const domainNodes = Array.isArray(input)
    ? input
        .map((item, idx) => toDomainNode(idx, item as FeDomain, questionBank))
        .filter((n): n is Node => Boolean(n))
    : [];

  return {
    graphData: {
      graphName: 'FE試験',
      root: makeNode('fe-root', 'FE試験', domainNodes, { collapsed: false }),
      questionAnswers: {},
    },
    questionBank,
  };
}

export function buildGraphDataFromFeSiken(input: unknown): GraphData {
  return buildFeSikenBundle(input).graphData;
}

export function isFeSikenGraphData(input: unknown): input is GraphData {
  if (!input || typeof input !== 'object') return false;

  const data = input as Partial<GraphData>;
  if (!data.root || typeof data.root !== 'object') return false;

  const root = data.root as Node;
  if (root.id !== 'fe-root') return false;
  if (!Array.isArray(root.children)) return false;

  for (const domain of root.children) {
    if (!domain || typeof domain.id !== 'string') return false;
    if (!domain.id.startsWith('domain-')) return false;
    if (!Array.isArray(domain.children)) return false;

    for (const category of domain.children) {
      if (!category || typeof category.id !== 'string') return false;
      if (!category.id.includes('-cat-')) return false;
      if (!Array.isArray(category.children)) return false;

      for (const subcategory of category.children) {
        if (!subcategory || typeof subcategory.id !== 'string') return false;
        if (!subcategory.id.includes('-sub-')) return false;
        if (!Array.isArray(subcategory.children)) return false;

        for (const type of subcategory.children) {
          if (!type || typeof type.id !== 'string') return false;
          if (!type.id.includes('-type-')) return false;
        }
      }
    }
  }

  return true;
}
