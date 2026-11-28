import cx from 'classnames';
import PropTypes from 'prop-types';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState, } from 'react';
import { noop, pick } from 'web-common/utils';
import { usePrevious } from 'web-common/hooks';
import { Spinner } from 'web-common/components';

import { isComposing } from '../../utils';

const NATIVE_INPUT_PROPS = ['autoFocus', 'form', 'id', 'inputMode', 'max', 'maxLength',
'min', 'minLength', 'name', 'placeholder', 'type', 'spellCheck', 'step', 'tabIndex'];

const Input = memo(forwardRef((props, ref) => {
	const { className = 'form-control', inputGroupClassName, isBusy, isDisabled, isReadOnly,
	isRequired, onBlur = noop, onCancel = noop, onCommit = noop, onChange = noop, onFocus = noop,
	onKeyDown = noop, selectOnFocus, validationError, value: initialValue, ...rest } = props;
	const [value, setValue] = useState(initialValue || '');
	const committedValue = useRef(initialValue || '');
	const input = useRef(null);
	const prevInitialValue = usePrevious(initialValue);
	const prevValidationError = usePrevious(validationError);

	const hasBeenCancelled = useRef(false);
	const hasBeenCommitted = useRef(false);

	//reset on every render
	hasBeenCancelled.current = false;
	hasBeenCommitted.current = false;

	const groupClassName = cx({
		'input-group': true,
		'input': true,
		'busy': isBusy
	}, inputGroupClassName);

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
	}, [onCommit, value]);

	const handleBlur = useCallback(ev => {
		if(ev.relatedTarget && ev.relatedTarget?.dataset?.suggestion) {
			return;
		}
		if (hasBeenCancelled.current || hasBeenCommitted.current) {
			return;
		}
		const shouldCancel = onBlur(ev);
		if(shouldCancel) {
			onCancel(value !== committedValue.current, ev);
			input.current.blur();
		} else {
			commit(ev);
		}
	}, [commit, onBlur, onCancel, value]);

	const handleFocus = useCallback(ev => {
		if(selectOnFocus) {
			ev.currentTarget.select();
		}
		onFocus(ev);
	}, [onFocus, selectOnFocus]);

	// While there are uncommitted changes, Escape and Enter only revert or commit them and stop
	// propagation, so that a container (e.g. a modal) acts on the key only once the field is clean
	const handleKeyDown = useCallback(ev => {
		const isDirty = value !== committedValue.current;
		switch (isComposing(ev) ? null : ev.key) {
			case 'Escape':
				hasBeenCancelled.current = true;
				if(isDirty) {
					setValue(committedValue.current);
					onCancel(true, ev);
					ev.stopPropagation();
				} else {
					onCancel(false, ev);
					input.current.blur();
				}
			break;
			case 'Enter':
				if(isDirty && !ev.metaKey && !ev.ctrlKey) {
					ev.stopPropagation();
				}
				commit(ev);
			break;
		}
		onKeyDown(ev);
	}, [commit, onCancel, onKeyDown, value])

	useEffect(() => {
		if(initialValue !== prevInitialValue) {
			setValue(initialValue);
			committedValue.current = initialValue;
		}
	}, [initialValue, prevInitialValue]);

	useEffect(() => {
		if(validationError !== prevValidationError && input.current.setCustomValidity) {
			input.current.setCustomValidity(validationError ? validationError : '');
		}
	}, [validationError, prevValidationError]);

	const inputProps = {
		className,
		disabled: isDisabled,
		onBlur: handleBlur,
		onChange: handleChange,
		onFocus: handleFocus,
		onKeyDown: handleKeyDown,
		readOnly: isReadOnly,
		ref: input,
		required: isRequired,
		value,
		...pick(rest, NATIVE_INPUT_PROPS),
		...pick(rest, key => key.match(/^(aria-|data-|on[A-Z]).*/))
	};

	var inputComponent = <input { ...inputProps } />;

	return (
		<div className={ groupClassName }>
			{ inputComponent }
			{ isBusy ? <Spinner small={ className.includes('form-control-sm') } /> : null }
		</div>
	);
}));

Input.displayName = 'Input';

Input.propTypes = {
	className: PropTypes.string,
	inputGroupClassName: PropTypes.string,
	isBusy: PropTypes.bool,
	isDisabled: PropTypes.bool,
	isReadOnly: PropTypes.bool,
	isRequired: PropTypes.bool,
	onBlur: PropTypes.func,
	onCancel: PropTypes.func,
	onChange: PropTypes.func,
	onCommit: PropTypes.func,
	onFocus: PropTypes.func,
	onKeyDown: PropTypes.func,
	selectOnFocus: PropTypes.bool,
	validationError: PropTypes.string,
	value: PropTypes.string,
};

export default Input;
