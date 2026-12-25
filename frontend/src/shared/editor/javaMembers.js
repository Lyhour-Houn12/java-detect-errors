/**
 * What can follow a dot, for the classes beginners use: `name(parameters):type of the result`.
 * "static X" is what follows the class name itself. The explanations are in i18n, under suggestions.members.
 */
const MEMBERS = {
  String:
    'length():int charAt(index):char equals(other):boolean equalsIgnoreCase(other):boolean isEmpty():boolean contains(text):boolean indexOf(text):int substring(start,end):String toUpperCase():String toLowerCase():String trim():String replace(old,new):String split(separator):String[]',
  array: 'length:int',
  Scanner:
    'nextInt():int nextDouble():double nextLine():String next():String nextBoolean():boolean hasNextInt():boolean close():void',
  ArrayList:
    'add(item):boolean get(index):item set(index,item):item remove(index):item size():int contains(item):boolean isEmpty():boolean clear():void',
  PrintStream: 'println():void print():void printf(format,values):void',
  'static System': 'out:PrintStream in:InputStream',
  'static Math':
    'max(a,b):number min(a,b):number abs(number):number pow(base,power):double sqrt(number):double round(number):long random():double PI:double',
  'static Integer': 'parseInt(text):int MAX_VALUE:int MIN_VALUE:int',
  'static Double': 'parseDouble(text):double',
  'static String': 'valueOf(value):String format(format,values):String',
  'static Arrays': 'toString(array):String sort(array):void',
};

const members = Object.fromEntries(
  Object.entries(MEMBERS).map(([type, list]) => [
    type,
    list.split(' ').map((member) => {
      const [, name, parameters, result] = member.match(/^(\w+)(?:\((.*)\))?:(.+)$/);
      return { name, result, parameters: parameters?.split(',').filter(Boolean) };
    }),
  ])
);

/** ArrayList<String> has the members of ArrayList, and every array has those of "array". */
const groupOf = (type) => (type.endsWith('[]') ? 'array' : type.replace(/<.*/, ''));

/** The members of a type, such as "String" or "static Math". `parameters` is missing for a field. */
export function membersOf(type) {
  const group = groupOf(type);
  return (members[group] ?? []).map((member) => ({ ...member, group }));
}

/** The type that a member gives, or undefined. An item of ArrayList<String> is a String. */
export function resultOf(type, name) {
  const result = membersOf(type).find((member) => member.name === name)?.result;
  return result === 'item' ? type.match(/<(.+)>/)?.[1] : result;
}

/** Classes that work only after an import. */
export const IMPORTS = ['Scanner', 'ArrayList', 'Arrays'];
