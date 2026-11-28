import cx from 'classnames';
import PropTypes from 'prop-types';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState, } from 'react';
import { noop, pick } from 'web-common/utils';
import { usePrevious } from 'web-common/hooks';
import { Spinner } from 'web-common/components';

import { isComposing } from '../../utils';

const NATIVE_INPUT_PROPS = ['autoComplete', 'autoFocus', 'cols', 'disabled', 'form', 'id',
'maxLength', 'minLength', 'name', 'placeholder', 'readOnly', 'required', 'rows', 'spellCheck',
'tabIndex', 'wrap'];

const TextAreaInput = memo(forwardRef((props, ref) => {
	const { className, inputGroupClassName, isBusy, value: initialValue, isSingleLine, onBlur = noop, onFocus =
	noop, onCancel = noop, onChange = noop, onCommit = noop, selectOnFocus, ...rest } = props;
	const [value, setValue] = useState(initialValue);
	const committedValue = useRef(initialValue);
	const prevInitialValue = usePrevious(initialValue);

	const input = useRef(null);
	const hasBeenCancelled = useRef(false);
	const hasBeenCommitted = useRef(false);

	const groupClassName = cx({
		'input-group': true,
		'textarea': true,
		'busy': isBusy
	}, inputGroupClassName);

	//reset on every render
	hasBeenCancelled.current = false;
	hasBeenCommitted.current = false;

	useImperativeHandle(ref, () => ({
		focus: () => {
			input.current.focus();
			if(selectOnFocus) {
				input.current.select();
			}
		}
	}));

	const handleChange = useCallback(ev => {
		setValue(ev.currentTarget.value);
		onChange(ev.currentTarget.value);
	}, [onChange]);

	const commit = useCallback(ev => {
		const isChanged = value !== committedValue.current;
		committedValue.current = value;
		onCommit(value, isChanged, ev);
		hasBeenCommitted.current = true;
	}, [onCommit, value]);

	const handleBlur = useCallback(ev => {
		const shouldCancel = onBlur(ev);
		if (hasBeenCancelled.current || hasBeenCommitted.current) {
			return;
		}
		if(shouldCancel) {
			onCancel(value !== committedValue.current, ev);
			hasBeenCancelled.current = true;
		} else {
			commit(ev);
		}
	}, [commit, onBlur, onCancel, value]);

	const handleFocus = useCallback(ev => {
		if(selectOnFocus) {
			ev.currentTarget.select();
		} else {
			onFocus(ev);
		}
	}, [onFocus, selectOnFocus]);

	// Same contract as Input: while there are uncommitted changes, Escape only reverts them and
	// stops propagation. Plain Enter inserts a new line, Cmd/Ctrl+Enter commits and propagates.
	const handleKeyDown = useCallback(ev => {
		switch (isComposing(ev) ? null : ev.key) {
			case 'Escape':
				hasBeenCancelled.current = true;
				if(value !== committedValue.current) {
					setValue(committedValue.current);
					onCancel(true, ev);
					ev.stopPropagation();
				} else {
					onCancel(false, ev);
				}
			break;
			case 'Enter':
				if(ev.metaKey || ev.ctrlKey) {
					commit(ev);
				} else if(ev.shiftKey || isSingleLine) {
					commit(ev);
					ev.preventDefault();
				}
			break;
		default:
			return;
		}
	}, [commit, isSingleLine, onCancel, value]);

	useEffect(() => {
		if(initialValue !== prevInitialValue) {
			committedValue.current = initialValue;
			if(initialValue !== value) {
				setValue(initialValue);
			}
		}
	}, [initialValue, value, prevInitialValue]);

	const textarea = (
		<textarea
			className={ className }
			onBlur={ handleBlur }
			onChange={ handleChange }
			onFocus={ handleFocus }
			onKeyDown={ handleKeyDown }
			ref={ input }
			value={ value }
			{ ...pick(rest, NATIVE_INPUT_PROPS) }
			{ ...pick(rest, key => key.match(/^(aria-|data-).*/)) }
		/>
	);

	return (
		<div className={ groupClassName }>
			{ textarea }
			{ isBusy && <Spinner small={ !!className?.includes('form-control-sm') } /> }
		</div>
	);
}));

TextAreaInput.displayName = 'TextAreaInput';
TextAreaInput.propTypes = {
		className: PropTypes.string,
		form: PropTypes.string,
		inputGroupClassName: PropTypes.string,
		isBusy: PropTypes.bool,
		isDisabled: PropTypes.bool,
		isReadOnly: PropTypes.bool,
		isRequired: PropTypes.bool,
		isSingleLine: PropTypes.bool,
		onBlur: PropTypes.func,
		onCancel: PropTypes.func,
		onChange: PropTypes.func,
		onCommit: PropTypes.func,
		onFocus: PropTypes.func,
		selectOnFocus: PropTypes.bool,
		value: PropTypes.string,
}

export default TextAreaInput;
