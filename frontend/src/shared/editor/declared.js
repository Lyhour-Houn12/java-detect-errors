import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';

const SCOPES = [
  ...['Block', 'ForStatement', 'EnhancedForStatement', 'LambdaExpression'],
  ...['MethodDeclaration', 'ConstructorDeclaration', 'CatchClause', 'ClassBody', 'Program'],
];
const TYPES = ['PrimitiveType', 'TypeName', 'GenericType', 'ArrayType', 'ScopedTypeName', 'void'];

/**
 * The variables, methods and classes that the code at `position` can use, the nearest first:
 * {name, kind, type, parameters}. `kind` is 'variable', 'method' or 'class'.
 */
export function declaredAt(state, position) {
  const tree = ensureSyntaxTree(state, state.doc.length, 50) ?? syntaxTree(state);
  const text = (node) => state.sliceDoc(node.from, node.to);
  const typeIn = (node) => {
    const type = TYPES.map((name) => node.getChild(name)).find(Boolean);
    return type ? text(type) : '';
  };
  const found = new Map();

  tree.iterate({
    enter({ name: nodeName, node }) {
      if (nodeName !== 'Definition') return;
      const { parent } = node;
      const name = text(node);
      if (parent.name === 'ClassDeclaration') {
        found.set(name, { name, kind: 'class', type: '' });
        return;
      }
      const isMethod = parent.name === 'MethodDeclaration';
      let scope = parent.parent;
      while (scope && !SCOPES.includes(scope.name)) scope = scope.parent;
      if (parent.name === 'ForSpec') scope = parent.parent;
      if (!scope || position < scope.from || position > scope.to) return;
      // A variable inside a method can be used only below the line that declares it.
      if (scope.name !== 'ClassBody' && node.to >= position) return;

      if (isMethod) {
        const parameters = (parent.getChild('FormalParameters')?.getChildren('FormalParameter') ?? [])
          .map((parameter) => parameter.getChild('Definition'))
          .filter(Boolean)
          .map(text);
        if (name !== 'main') found.set(name, { name, kind: 'method', type: typeIn(parent), parameters });
        return;
      }
      const type = typeIn(parent.name === 'VariableDeclarator' ? parent.parent : parent);
      const isArray = parent.name === 'VariableDeclarator' && parent.getChild('Dimension'); // int a[]
      found.set(name, { name, kind: 'variable', type: isArray ? `${type}[]` : type });
    },
  });
  return [...found.values()].reverse();
}
