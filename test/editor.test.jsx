import '@testing-library/jest-dom'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { getAllByRole, getByRole, screen, waitFor, queryByRole } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { getZotero } from 'web-common/zotero';

import { applyAdditionalJestTweaks } from './utils/common';
import { installMockedXHR, uninstallMockedXHR, installUnhandledRequestHandler } from './utils/xhr-mock';
import Container from '../src/js/components/container';
import { renderWithProviders } from './utils/render';
import modernLanguageAssociationStyle from './fixtures/modern-language-association.xml';
import schema from './fixtures/schema.json';
import localStorage100Items from './fixtures/local-storage-100-items.json';

import CSL from 'citeproc';
window.CSL = CSL;

applyAdditionalJestTweaks();

describe('Editor', () => {
	const handlers = [];
	const server = setupServer(...handlers)

	beforeAll(() => {
		installUnhandledRequestHandler(server);
		installMockedXHR();
	});

	beforeEach(() => {
		window.jsdom.reconfigure({ url: 'http://localhost/' });
		server.use(
			http.get('https://api.zotero.org/schema', () => {
				return HttpResponse.json(schema);
			})
		);
		server.use(
			http.get('https://www.zotero.org/styles/modern-language-association', () => {
				return HttpResponse.text(modernLanguageAssociationStyle, {
					headers: { 'Content-Type': 'application/vnd.citationstyles.style+xml' },
				});
			}),
		);
		localStorage.setItem(
			'zotero-bib-items',
			JSON.stringify(localStorage100Items.slice(0, 5)) // improve performance by using a small slice
		);
		localStorage.setItem('zotero-bib-title', 'hello world');
	});

	afterEach(() => server.resetHandlers());

	afterAll(() => {
		uninstallMockedXHR();
		server.close();
	});

	test('Supports adding item of selected type manually', async () => {
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		expect(
			getAllByRole(
				await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 }),
				'listitem', { name: 'Citation' }
			)
		).toHaveLength(5);

		const manualEntryButton = screen.getByRole(
			'button', { name: 'Manual Entry' }
		);
		user.click(manualEntryButton);
		const dialog = await screen.findByRole('dialog', { name: 'Item Editor' });
		const titleField = getByRole(dialog, 'textbox', { name: 'Title' });
		user.type(titleField, 'hello world');
		const inputTypeCombo = screen.getByRole('combobox', { name: 'Item Type' });
		expect(inputTypeCombo).toHaveTextContent('Book');
		expect(getByRole(dialog, 'textbox', { name: 'ISBN' })).toBeInTheDocument();
		expect(queryByRole(dialog, 'textbox', { name: 'Publication' })).not.toBeInTheDocument();
		await user.click(inputTypeCombo);
		await user.selectOptions(screen.getByRole('listbox', { name: 'Item Type' }), 'Journal Article');
		await waitFor(() => expect(inputTypeCombo).toHaveTextContent('Journal Article'));
		expect(queryByRole(dialog, 'textbox', { name: 'ISBN' })).not.toBeInTheDocument();
		expect(getByRole(dialog, 'textbox', { name: 'Publication' })).toBeInTheDocument();
		const doneButton = screen.getByRole('button', { name: 'Done' });
		user.click(doneButton);

		expect(
			getAllByRole(
				await screen.findByRole('list', { name: 'Bibliography' }),
				'listitem', { name: 'Citation' }
			)
		).toHaveLength(6);
	});

	test('It should use base-type-mappings when changing item types', async () => {
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const manualEntryButton = screen.getByRole(
			'button', { name: 'Manual Entry' }
		);
		user.click(manualEntryButton);
		const dialog = await screen.findByRole('dialog', { name: 'Item Editor' });
		const inputTypeCombo = screen.getByRole('combobox', { name: 'Item Type' });
		await user.click(inputTypeCombo);
		await user.selectOptions(screen.getByRole('listbox', { name: 'Item Type' }), 'Journal Article');
		const publicationField = getByRole(dialog, 'textbox', { name: 'Publication' });
		user.type(publicationField, 'Lorem Ipsum{enter}');
		const listItem = getByRole(dialog, 'listitem', { name: 'Publication' });
		await waitFor(() => expect(getByRole(listItem, 'progressbar')).toBeInTheDocument());
		await waitFor(() => expect(queryByRole(listItem, 'progressbar')).not.toBeInTheDocument(), { timeout: 3000 });

		await user.click(inputTypeCombo);
		await user.selectOptions(screen.getByRole('listbox', { name: 'Item Type' }), 'Radio Broadcast');
		await waitFor(() => expect(inputTypeCombo).toHaveTextContent('Radio Broadcast'));

		await waitFor(() => expect(queryByRole(dialog, 'textbox', { name: 'Publication' })).not.toBeInTheDocument(), { timeout: 3000 });
		expect(getByRole(dialog, 'textbox', { name: 'Program Title' })).toHaveValue('Lorem Ipsum');
	});

	test('It supports editing exisiting items', async () => {
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const bibliography = await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 });
		const firstCitation = getAllByRole(bibliography, 'listitem')[0];
		user.click(firstCitation);
		const dialog = await screen.findByRole('dialog', { name: 'Item Editor' });
		const titleField = getByRole(dialog, 'textbox', { name: 'Title' });
		expect(titleField).toHaveValue('Delineation of the intimate details of the backbone conformation of pyridine nucleotide coenzymes in aqueous solution');
		await user.type(titleField, '{backspace}hello world{enter}', { initialSelectionStart: 0, initialSelectionEnd: titleField.value.length });
		const listItem = getByRole(dialog, 'listitem', { name: 'Title' });
		await waitFor(() => expect(getByRole(listItem, 'progressbar')).toBeInTheDocument());
		await waitFor(() => expect(queryByRole(listItem, 'progressbar')).not.toBeInTheDocument(), { timeout: 3000 });
		expect(titleField).toHaveValue('hello world');
		user.click(screen.getByRole('button', { name: 'Done' }));
		expect(firstCitation).toHaveTextContent(/Hello World/);
	});

	const openFirstCitationInEditor = async user => {
		const bibliography = await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 });
		const firstCitation = getAllByRole(bibliography, 'listitem')[0];
		await user.click(firstCitation);
		const dialog = await screen.findByRole('dialog', { name: 'Item Editor' });
		return { dialog, firstCitation };
	};

	const queryEditor = () => screen.queryByRole('dialog', { name: 'Item Editor' });

	test.each(['Title', 'Last Name', 'Extra'])('Escape in an edited "%s" field reverts it, a second Escape closes the editor', async fieldName => {
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const { dialog } = await openFirstCitationInEditor(user);
		const field = getAllByRole(dialog, 'textbox', { name: fieldName })[0];
		const originalValue = field.value;

		await user.click(field);
		await user.type(field, 'Reverted');
		await user.keyboard('{Escape}');
		expect(queryEditor()).toBeInTheDocument();
		expect(field).toHaveValue(originalValue);
		expect(field).toHaveFocus();

		await user.keyboard('{Escape}');
		await waitFor(() => expect(queryEditor()).not.toBeInTheDocument());
		expect(localStorage.getItem('zotero-bib-items')).not.toMatch(/Reverted/);
	});

	test('Enter in an edited field commits it, a second Enter closes the editor', async () => {
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const { dialog, firstCitation } = await openFirstCitationInEditor(user);
		const titleField = getByRole(dialog, 'textbox', { name: 'Title' });

		await user.type(titleField, '{backspace}hello world{enter}', { initialSelectionStart: 0, initialSelectionEnd: titleField.value.length });
		expect(queryEditor()).toBeInTheDocument();
		expect(titleField).toHaveValue('hello world');

		await user.keyboard('{enter}');
		await waitFor(() => expect(queryEditor()).not.toBeInTheDocument());
		await waitFor(() => expect(firstCitation).toHaveTextContent(/Hello World/));
		expect(localStorage.getItem('zotero-bib-items')).toMatch(/hello world/);
	});

	test.each(['Title', 'Extra'])('Ctrl+Enter in an edited "%s" field commits it and closes the editor', async fieldName => {
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const { dialog } = await openFirstCitationInEditor(user);
		const field = getByRole(dialog, 'textbox', { name: fieldName });

		await user.click(field);
		await user.type(field, 'Committed');
		await user.keyboard('{Control>}{Enter}{/Control}');
		await waitFor(() => expect(queryEditor()).not.toBeInTheDocument());
		await waitFor(() => expect(localStorage.getItem('zotero-bib-items')).toMatch(/Committed/));
	});

	test('Enter and Escape in a dropdown act on the dropdown before the editor', async () => {
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		await openFirstCitationInEditor(user);
		const itemTypeCombo = screen.getByRole('combobox', { name: 'Item Type' });

		itemTypeCombo.focus();
		await user.keyboard('{enter}');
		expect(screen.getByRole('listbox', { name: 'Item Type' })).toBeInTheDocument();
		expect(queryEditor()).toBeInTheDocument();

		await user.keyboard('{Escape}');
		expect(screen.queryByRole('listbox', { name: 'Item Type' })).not.toBeInTheDocument();
		expect(queryEditor()).toBeInTheDocument();

		await user.keyboard('{Escape}');
		await waitFor(() => expect(queryEditor()).not.toBeInTheDocument());
	});

	test('It adds a new creator', async () => {
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const manualEntryButton = screen.getByRole(
			'button', { name: 'Manual Entry' }
		);
		await user.click(manualEntryButton);
		const dialog = await screen.findByRole('dialog', { name: 'Item Editor' });
		const author = getByRole(dialog, 'listitem', { name: 'Author' });

		const creatorType = getByRole(author, 'combobox', { name: 'Creator Type' });
		await user.click(creatorType);
		user.selectOptions(getByRole(author, 'listbox', { name: 'Creator Type' }), 'Editor');

		const firstNameInput = getByRole(author, 'textbox', { name: 'First Name' });
		await user.type(firstNameInput, 'John');
		const lastNameInput = getByRole(author, 'textbox', { name: 'Last Name' });
		await user.type(lastNameInput, 'Doe');

		const addCreatorButton = getByRole(author, 'button', { name: 'Add Creator' });
		await user.click(addCreatorButton);

		const authors = getAllByRole(dialog, 'listitem', { name: 'Editor' });
		expect(authors).toHaveLength(2);
		const newAuthor = authors[1];

		const newAuthorFirstNameInput = getByRole(newAuthor, 'textbox', { name: 'First Name' });
		await user.type(newAuthorFirstNameInput, 'Jane');
		const newAuthorLastNameInput = getByRole(newAuthor, 'textbox', { name: 'Last Name' });
		await user.type(newAuthorLastNameInput, 'Smith');
		const switchCreatorTypeButton = getByRole(newAuthor, 'button', { name: 'Switch Creator Type' });
		await user.click(switchCreatorTypeButton);
		const newAuthorName = getByRole(newAuthor, 'textbox', { name: 'Name' });
		expect(newAuthorName).toHaveValue('Jane Smith');

		const doneButton = screen.getByRole('button', { name: 'Done' });
		await user.click(doneButton);

		const bibliography = await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 });
		expect(bibliography).toHaveTextContent(/Doe, John/);
		expect(bibliography).toHaveTextContent(/Jane Smith/);
	});

	test("It parses descriptive string as date", async () => {
		localStorage.removeItem('zotero-bib-items');
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const manualEntryButton = screen.getByRole(
			'button', { name: 'Manual Entry' }
		);
		await user.click(manualEntryButton);
		const dialog = await screen.findByRole('dialog', { name: 'Item Editor' });


		const inputTypeCombo = screen.getByRole('combobox', { name: 'Item Type' });
		await user.click(inputTypeCombo);
		await user.selectOptions(screen.getByRole('listbox', { name: 'Item Type' }), 'Web Page');

		const dateField = getByRole(dialog, 'textbox', { name: 'Date' });
		await user.type(dateField, 'today');

		const doneButton = screen.getByRole('button', { name: 'Done' });
		await user.click(doneButton);
		const bibliography = await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 });
		const citation = getAllByRole(bibliography, 'listitem')[0]
			.querySelector('.csl-entry-container').innerHTML;
		const dateParsedBackFromCitation = getZotero().Date.strToISO(citation);
		const expectedDate = getZotero().Date.parseDescriptiveString('today');
		expect(dateParsedBackFromCitation).toEqual(expectedDate);
	});

	test.each([
		['1995-1996', '1995–1996'],
		['circa 1995', '[1995?]'],
		['2004-06~', '[Jun. 2004?]'],
		['-429', '429BC'],
		['1000-900 BCE', '1000–900BC'],
		['"May 2021"', 'May 2021'],
		['January 20BC', 'Jan. 20BC'],
		['March 15, 44 BC', '15 Mar. 44BC'],
	])('It saves date %s as typed and cites it as %s', async (date, citedDate) => {
		localStorage.removeItem('zotero-bib-items');
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const manualEntryButton = screen.getByRole(
			'button', { name: 'Manual Entry' }
		);
		await user.click(manualEntryButton);
		const dialog = await screen.findByRole('dialog', { name: 'Item Editor' });

		const inputTypeCombo = screen.getByRole('combobox', { name: 'Item Type' });
		await user.click(inputTypeCombo);
		await user.selectOptions(screen.getByRole('listbox', { name: 'Item Type' }), 'Web Page');

		await user.type(getByRole(dialog, 'textbox', { name: 'Title' }), 'Dated Page');
		await user.type(getByRole(dialog, 'textbox', { name: 'Date' }), date);

		const doneButton = screen.getByRole('button', { name: 'Done' });
		await user.click(doneButton);
		const bibliography = await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 });
		const citation = getAllByRole(bibliography, 'listitem')[0]
			.querySelector('.csl-entry-container');
		expect(citation).toHaveTextContent(`Dated Page. ${citedDate}.`);
		expect(JSON.parse(localStorage.getItem('zotero-bib-items'))[0].date).toBe(date);
	});

	test('It shows an item the style renders nothing for as an error entry', async () => {
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		await user.click(screen.getByRole('button', { name: 'Manual Entry' }));
		const dialog = await screen.findByRole('dialog', { name: 'Item Editor' });

		await user.click(screen.getByRole('combobox', { name: 'Item Type' }));
		await user.selectOptions(screen.getByRole('listbox', { name: 'Item Type' }), 'Presentation');

		// MLA renders nothing for a presentation that only has a date, and citeproc-js leaves its
		// entry out of the bibliography without recording an error
		await user.type(getByRole(dialog, 'textbox', { name: 'Date' }), '2020-01-02');
		await user.click(screen.getByRole('button', { name: 'Done' }));

		const bibliography = await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 });
		await waitFor(() => expect(getAllByRole(bibliography, 'listitem', { name: 'Citation' })).toHaveLength(6));
		const errorCitations = getAllByRole(bibliography, 'listitem', { name: 'Citation' })
			.filter(citation => citation.classList.contains('error'));
		expect(errorCitations).toHaveLength(1);
		expect(errorCitations[0].querySelector('.csl-entry-container')).toHaveTextContent('Untitled');
	});

	test('It shows an empty item as the same error entry as an item the style renders nothing for', async () => {
		localStorage.setItem('zotero-bib-items', JSON.stringify([
			...localStorage100Items.slice(0, 5),
			{ key: '23456789', version: 0, itemType: 'presentation', date: '2020-01-02', tags: [], creators: [] },
		]));
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		expect(
			getAllByRole(
				await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 }),
				'listitem', { name: 'Citation' }
			)
		).toHaveLength(6);

		await user.click(screen.getByRole('button', { name: 'Manual Entry' }));
		await screen.findByRole('dialog', { name: 'Item Editor' });
		await user.click(screen.getByRole('combobox', { name: 'Item Type' }));
		await user.selectOptions(screen.getByRole('listbox', { name: 'Item Type' }), 'Journal Article');
		await user.click(screen.getByRole('button', { name: 'Done' }));

		const bibliography = await screen.findByRole('list', { name: 'Bibliography' });
		await waitFor(() => expect(getAllByRole(bibliography, 'listitem', { name: 'Citation' })).toHaveLength(7));
		const errorEntries = getAllByRole(bibliography, 'listitem', { name: 'Citation' })
			.filter(citation => citation.classList.contains('error'))
			.map(citation => citation.querySelector('.csl-entry-container').innerHTML);
		expect(errorEntries).toHaveLength(2);
		expect(errorEntries[0]).toBe(errorEntries[1]);
		expect(errorEntries[0]).toBe('<i>Untitled</i>');
	});

	const storeSingleItem = item => localStorage.setItem('zotero-bib-items', JSON.stringify([
		{ key: 'ABCD2345', version: 0, title: 'Stored Title', creators: [], tags: [], ...item },
	]));

	const getStoredItem = () => JSON.parse(localStorage.getItem('zotero-bib-items'))[0];

	test.each([
		[
			'moves a book\'s original date from Extra to its field',
			{ itemType: 'book', extra: 'original-date: 1901' },
			{ 'Original Date': '1901', 'Extra': '' },
			{ originalDate: '1901', extra: '' },
		],
		[
			'moves a web page\'s publisher from Extra to its field',
			{ itemType: 'webpage', extra: 'note\nPublisher: ACME' },
			{ 'Publisher': 'ACME', 'Extra': 'note' },
			{ publisher: 'ACME', extra: 'note' },
		],
		[
			'keeps a line in Extra if its field already has a value',
			{ itemType: 'book', originalDate: '1900', extra: 'original-date: 1901' },
			{ 'Original Date': '1900', 'Extra': 'original-date: 1901' },
			{ originalDate: '1900', extra: 'original-date: 1901' },
		],
	])('It %s', async (_, item, expectedFields, expectedStoredItem) => {
		storeSingleItem(item);
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const { dialog } = await openFirstCitationInEditor(user);

		for (const [name, value] of Object.entries(expectedFields)) {
			const fields = getAllByRole(dialog, 'textbox', { name });
			expect(fields).toHaveLength(1);
			expect(fields[0]).toHaveValue(value);
		}
		expect(getStoredItem()).toMatchObject(expectedStoredItem);
	});

	test('Editing Extra keeps a book\'s original date', async () => {
		storeSingleItem({ itemType: 'book', extra: 'original-date: 1901' });
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		const { dialog, firstCitation } = await openFirstCitationInEditor(user);
		const extraField = getByRole(dialog, 'textbox', { name: 'Extra' });

		await user.click(extraField);
		await user.type(extraField, 'unrelated note');
		await user.click(screen.getByRole('button', { name: 'Done' }));

		await waitFor(() => expect(getStoredItem().extra).toBe('unrelated note'));
		expect(getStoredItem().originalDate).toBe('1901');
		await waitFor(() => expect(firstCitation).toHaveTextContent(/1901/));
	});
});
