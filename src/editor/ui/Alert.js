import Localization from '../../utils/Localization';
import {globalx, globaly, newHTML, setProps} from '../../utils/lib';

let balloon = undefined;

export default class Alert {
    static get balloon () {
        return balloon;
    }

    static close () {
        if (!balloon) {
            return;
        }
        if (balloon.parentNode) {
            balloon.parentNode.removeChild(balloon);
        }
        balloon = undefined;
    }

    static open (p, obj, label, color) {
        if (balloon) {
            Alert.close();
        }
        balloon = newHTML('div', 'editor-toast', p);
        balloon.icon = obj;
        balloon.dir = Localization.isRTL() ? 'rtl' : 'ltr';
        balloon.textContent = label;
        const left = Math.max(16, globalx(obj) + (obj.offsetWidth / 2));
        const top = Math.max(10, globaly(obj) + obj.offsetHeight + 8);
        setProps(balloon.style, {
            left: left + 'px',
            top: top + 'px',
            background: color || 'var(--color-primary)'
        });
    }
}
