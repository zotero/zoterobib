const presets = [
	["@babel/preset-env", {
		"debug": !!process.env.DEBUG || false,
	}],
	['@babel/preset-react', {
		'runtime': 'automatic',
		'development': process.env.NODE_ENV === 'development',
		'importSource': process.env.NODE_ENV === 'development' ? '@welldone-software/why-did-you-render' : undefined,
	}],
];

const plugins = [
	["babel-plugin-polyfill-corejs3", {
		"method": "usage-global",
		"version": "3.49",
	}],
];

// Jest runs ESM dependencies (e.g. @mswjs/interceptors) as CommonJS, where `import.meta` is a syntax error
const transformImportMetaUrl = ({ template }) => ({
	visitor: {
		MemberExpression(path) {
			const { object, property } = path.node;
			if (object.type === 'MetaProperty' && object.meta.name === 'import' && object.property.name === 'meta' && property.name === 'url') {
				path.replaceWith(template.expression.ast`require('node:url').pathToFileURL(__filename).href`);
			}
		},
	},
});

const env = {
	test: {
		plugins: [transformImportMetaUrl],
	},
};


module.exports = { presets, plugins, env };
